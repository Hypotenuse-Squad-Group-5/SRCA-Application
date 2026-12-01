// One-time message shown on the next page ("Entry approved.").
module.exports = (req, text, type = 'ok') => { req.session.flash = { text, type }; };
