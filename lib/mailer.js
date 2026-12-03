// Email. deliver() is what the app uses: it sends through Amazon SES when SES
// is configured (AWS_REGION + SES_FROM_EMAIL), and otherwise prints the email
// to the log (local development). It never throws: a visitor's form is
// already saved when its emails go out, so a mail problem is logged, not shown.
// (While SES is in "sandbox" mode it only delivers to verified addresses;
// other recipients fail and show as "[mailer] SES failed" in the log.)
// Overdue reminders call sendSes() directly.
const crypto = require('node:crypto');

async function send({ to, subject, text }) {
  console.log('\n[mailer:dev] To: ' + to + '\nSubject: ' + subject + '\n' + text + '\n');
  return { queued: true, mode: 'mock' };
}

async function getAwsCredentials() {
  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
    return { accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY, sessionToken: process.env.AWS_SESSION_TOKEN };
  }
  // Prefer the Elastic Beanstalk EC2 instance profile (IMDSv2), avoiding long-lived keys.
  const base = 'http://169.254.169.254/latest';
  const tokenResponse = await fetch(base + '/api/token', {
    method: 'PUT', headers: { 'X-aws-ec2-metadata-token-ttl-seconds': '21600' }, signal: AbortSignal.timeout(3000),
  });
  if (!tokenResponse.ok) throw new Error('Could not obtain an EC2 metadata token for the SES instance role.');
  const token = await tokenResponse.text();
  const headers = { 'X-aws-ec2-metadata-token': token };
  const roleResponse = await fetch(base + '/meta-data/iam/security-credentials/', { headers, signal: AbortSignal.timeout(3000) });
  if (!roleResponse.ok) throw new Error('No IAM role is attached to this application instance.');
  const role = (await roleResponse.text()).trim().split('\n')[0];
  if (!role) throw new Error('The application instance IAM role name was empty.');
  const credentialsResponse = await fetch(base + '/meta-data/iam/security-credentials/' + encodeURIComponent(role), { headers, signal: AbortSignal.timeout(3000) });
  if (!credentialsResponse.ok) throw new Error('Could not retrieve temporary credentials from the application instance role.');
  const data = await credentialsResponse.json();
  if (data.Code !== 'Success' || !data.AccessKeyId || !data.SecretAccessKey) throw new Error('The application instance role returned invalid credentials.');
  return { accessKeyId: data.AccessKeyId, secretAccessKey: data.SecretAccessKey, sessionToken: data.Token };
}

const hmac = (key, value, encoding) => crypto.createHmac('sha256', key).update(value, 'utf8').digest(encoding);
const sha256 = value => crypto.createHash('sha256').update(value, 'utf8').digest('hex');

const getRegion = () => String(process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || '').trim();
const getFromEmail = () => String(process.env.SES_FROM_EMAIL || '').trim();

async function sendSes({ to, subject, text }) {
  const region = getRegion();
  const from = getFromEmail();
  if (!region || !from) throw new Error('SES is not configured: set AWS_REGION and SES_FROM_EMAIL.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || ''))) throw new Error('SES recipient must be a valid email address.');
  if (!String(subject || '').trim() || !String(text || '').trim()) throw new Error('SES email subject and body are required.');
  const credentials = await getAwsCredentials();
  const host = 'email.' + region + '.amazonaws.com';
  const path = '/v2/email/outbound-emails';
  const body = JSON.stringify({
    FromEmailAddress: from,
    Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: subject, Charset: 'UTF-8' }, Body: { Text: { Data: text, Charset: 'UTF-8' } } } },
    ...(process.env.SES_CONFIGURATION_SET ? { ConfigurationSetName: process.env.SES_CONFIGURATION_SET } : {}),
  });
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256(body);
  const headers = { 'content-type': 'application/json', host, 'x-amz-date': amzDate, 'x-amz-content-sha256': payloadHash };
  if (credentials.sessionToken) headers['x-amz-security-token'] = credentials.sessionToken;
  const signedHeaders = Object.keys(headers).sort().join(';');
  const canonicalHeaders = Object.keys(headers).sort().map(k => k + ':' + String(headers[k]).trim() + '\n').join('');
  const canonicalRequest = ['POST', path, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = dateStamp + '/' + region + '/ses/aws4_request';
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');
  const kDate = hmac('AWS4' + credentials.secretAccessKey, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 'ses');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = hmac(kSigning, stringToSign, 'hex');
  headers.authorization = 'AWS4-HMAC-SHA256 Credential=' + credentials.accessKeyId + '/' + scope + ', SignedHeaders=' + signedHeaders + ', Signature=' + signature;

  // fetch supplies the Host header itself; do not pass it explicitly.
  const requestHeaders = { ...headers };
  delete requestHeaders.host;
  const response = await fetch('https://' + host + path, { method: 'POST', headers: requestHeaders, body, signal: AbortSignal.timeout(15000) });
  const responseText = await response.text();
  if (!response.ok) throw new Error('Amazon SES rejected the message (' + response.status + '): ' + responseText.slice(0, 1000));
  let result = {};
  try { result = responseText ? JSON.parse(responseText) : {}; } catch (_) { /* SES may return an empty body */ }
  return { queued: true, mode: 'ses', messageId: result.MessageId || null };
}

const sesConfigured = () => !!(getRegion() && getFromEmail());

function getSesStatus() {
  const region = getRegion();
  const fromEmail = getFromEmail();
  return {
    configured: !!(region && fromEmail),
    region: region || null,
    fromEmail: fromEmail || null,
  };
}

async function deliver(msg) {
  try {
    return sesConfigured() ? await sendSes(msg) : await send(msg);
  } catch (err) {
    const sandboxHint = /not verified/i.test(err.message)
      ? ' (SES sandbox mode only delivers to verified email addresses)'
      : '';
    console.error('[mailer] SES failed' + sandboxHint + ' for "' + msg.subject + '": ' + err.message);
    return { queued: false, mode: 'failed', error: err.message };
  }
}

module.exports = { send, sendSes, deliver, sesConfigured, getSesStatus };
