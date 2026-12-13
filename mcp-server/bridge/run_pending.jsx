// Antigravity Edit - Standalone ExtendScript Bridge Runner (ES3)
// Run this script inside Premiere Pro (e.g., via "ExtendScript + AI Plugins")
// to execute the latest script queued by the antigravity-edit MCP server.

(function () {
  var bridgeFolder = new File($.fileName).parent;
  var pendingJsonFile = new File(bridgeFolder.fsName + "/pending.json");
  var pendingJsxFile = new File(bridgeFolder.fsName + "/pending.jsx");
  var resultsFolder = new Folder(bridgeFolder.fsName + "/results");
  if (!resultsFolder.exists) {
    resultsFolder.create();
  }

  function escapeStr(s) {
    s = String(s);
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === "\\") out += "\\\\";
      else if (c === '"') out += '\\"';
      else if (c === "\n") out += "\\n";
      else if (c === "\r") out += "\\r";
      else if (c === "\t") out += "\\t";
      else out += c;
    }
    return out;
  }

  function readTextFile(file) {
    file.encoding = "UTF-8";
    file.open("r");
    var txt = file.read();
    file.close();
    return txt;
  }

  function writeTextFile(file, content) {
    file.encoding = "UTF-8";
    file.open("w");
    file.write(content);
    file.close();
  }

  if (!pendingJsxFile.exists) {
    alert("Antigravity Edit: No pending.jsx found in " + bridgeFolder.fsName);
    return;
  }

  var jobId = "manual-" + (new Date().getTime());
  if (pendingJsonFile.exists) {
    var metaText = readTextFile(pendingJsonFile);
    var m = /"id"\s*:\s*"([^"]+)"/.exec(metaText);
    if (m && m[1]) {
      jobId = m[1];
    }
  }

  var resultText = "";
  try {
    var rawOut = $.evalFile(pendingJsxFile);
    resultText = (typeof rawOut === "string" && rawOut.length > 0)
      ? rawOut
      : '{"ok":true,"result":"Executed without return value"}';
  } catch (err) {
    resultText = '{"ok":false,"error":"' + escapeStr(err && err.message ? err.message : String(err)) + '"}';
  }

  var outFile = new File(resultsFolder.fsName + "/" + jobId + ".json");
  writeTextFile(outFile, resultText);

  if (pendingJsonFile.exists) {
    try {
      pendingJsonFile.remove();
    } catch (e) {}
  }
})();
