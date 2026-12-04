/* Display server timestamps in the visitor's own device time zone. */
(function () {
  const format = value => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: 'numeric', minute: '2-digit',
    }).format(date);
  };
  document.querySelectorAll('time.local-datetime[datetime]').forEach(el => {
    const value = format(el.getAttribute('datetime'));
    if (value) el.textContent = value;
  });
})();
