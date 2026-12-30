(function () {
  var path = location.pathname;
  if (!path.endsWith("/") && !/\.[a-z0-9]+$/i.test(path)) {
    location.replace(path + "/" + location.search + location.hash);
  }
})();
