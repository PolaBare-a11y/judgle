/* JUDGLE SIGN-IN - keeps a sign-in the same way on every page (editor sign-in on AGC Qualification and the Athlete
   Dashboard, GA admin on Assessment Admin, judges on Judge Assessment). Load after js/judgle-storage.js.

   "Keep me signed in on this device" ticked:   kept on the device (localStorage) for REMEMBER_DAYS.
   Not ticked (the default):                    kept only until the tab is closed (sessionStorage), at most SESSION_HOURS.
   Passwords are never kept: the Worker swaps the password for a signed sign-in (tools/sporttech-proxy/worker.js), and
   these lifetimes match its own. Anything kept by an older version that holds a password is forgotten. */
(function (root) {
  'use strict';
  var SESSION_HOURS = 12, REMEMBER_DAYS = 30;

  function read(store, key) { try { var v = store.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function drop(store, key) { try { store.removeItem(key); } catch (e) {} }
  function stores() { var s = []; try { s.push(sessionStorage); } catch (e) {} try { s.push(localStorage); } catch (e) {} return s; }

  // The sign-in kept under key, or null (none, ended, or an old one holding a password: those are deleted).
  function load(key) {
    var list = stores();
    for (var i = 0; i < list.length; i++) {
      var v = read(list[i], key);
      if (!v) continue;
      if (typeof v !== 'object' || 'password' in v || !(v.expires > Date.now())) { clear(key); return null; }
      return v;
    }
    return null;
  }
  // value: what to keep (a sign-in from the Worker has its own expires; otherwise one is set here).
  function save(key, value, remember) {
    var v = Object.assign({}, value, { remember: !!remember });
    if (!(v.expires > Date.now())) v.expires = Date.now() + (remember ? REMEMBER_DAYS * 24 : SESSION_HOURS) * 3600e3;
    clear(key);
    try { (remember ? localStorage : sessionStorage).setItem(key, JSON.stringify(v)); } catch (e) {}
    return v;
  }
  function clear(key) { stores().forEach(function (s) { drop(s, key); }); }

  root.JudgleSignIn = { load: load, save: save, clear: clear, SESSION_HOURS: SESSION_HOURS, REMEMBER_DAYS: REMEMBER_DAYS };
})(window);
