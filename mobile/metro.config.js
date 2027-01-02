const http = require("node:http");
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const site = path.resolve(__dirname, "..");

// The app shares the site's pure code and its texts. What those files import comes from the app's own modules: a cloud
// build installs nothing else.
config.watchFolders = [path.join(site, "lib"), path.join(site, "messages")];
const inside = (file) => !path.relative(__dirname, file).startsWith("..");
config.resolver.resolveRequest = (context, name, platform) => {
  const bare = !/^[./@~]\/|^\.\.?$|^\.\.\//.test(name);
  const from = bare && !inside(context.originModulePath) ? path.join(__dirname, "package.json") : context.originModulePath;
  return context.resolveRequest({ ...context, originModulePath: from }, name, platform);
};

// The preview in a browser (npm run web) asks this server, which passes the question on to the site on this computer:
// the site lets no other address in. A phone asks the site itself (src/lib/api.ts).
config.server.enhanceMiddleware = (metro) => (req, res, next) => {
  if (!req.url.startsWith("/api/m/")) return metro(req, res, next);
  const keep = ["content-type", "content-length", "authorization", "x-nasiya-pin"];
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([key]) => keep.includes(key)));
  const up = http.request({ host: "127.0.0.1", port: 3000, path: req.url, method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on("error", () => res.writeHead(502).end());
  req.pipe(up);
};

module.exports = config;
