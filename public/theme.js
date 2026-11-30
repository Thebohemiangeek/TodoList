// Runs before first paint so a stored theme choice never flashes the wrong colours.
try {
  var t = localStorage.getItem('todolist:theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch (e) {
  /* storage blocked: follow the system theme */
}
