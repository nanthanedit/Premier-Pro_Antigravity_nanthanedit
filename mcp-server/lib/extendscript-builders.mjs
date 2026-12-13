// ES3-safe ExtendScript (Premiere Pro) code builders.
// All generated scripts avoid ES5+/ES6 syntax (no let/const, no arrow functions,
// no native JSON dependency) so they run reliably inside Premiere Pro's ExtendScript engine.

export const ES3_HELPERS = `
function __agEscapeStr(s) {
  s = String(s);
  var out = "";
  for (var i = 0; i < s.length; i++) {
    var c = s.charAt(i);
    if (c === "\\\\") out += "\\\\\\\\";
    else if (c === "\\"") out += "\\\\\\"";
    else if (c === "\\n") out += "\\\\n";
    else if (c === "\\r") out += "\\\\r";
    else if (c === "\\t") out += "\\\\t";
    else out += c;
  }
  return out;
}

function __agToJson(val) {
  if (val === null || typeof val === "undefined") return "null";
  var t = typeof val;
  if (t === "number") return isFinite(val) ? String(val) : "null";
  if (t === "boolean") return val ? "true" : "false";
  if (t === "string") return '"' + __agEscapeStr(val) + '"';
  if (val instanceof Array) {
    var arr = [];
    for (var i = 0; i < val.length; i++) {
      arr.push(__agToJson(val[i]));
    }
    return "[" + arr.join(",") + "]";
  }
  if (t === "object") {
    var parts = [];
    for (var k in val) {
      if (val.hasOwnProperty(k) && typeof val[k] !== "function" && typeof val[k] !== "undefined") {
        parts.push('"' + __agEscapeStr(k) + '":' + __agToJson(val[k]));
      }
    }
    return "{" + parts.join(",") + "}";
  }
  return "null";
}

function __agFindItemByPathOrName(parentBin, target) {
  if (!parentBin || !parentBin.children) return null;
  var i, child;
  for (i = 0; i < parentBin.children.numItems; i++) {
    child = parentBin.children[i];
    try {
      if (child.name === target || child.nodeId === target) return child;
      if (child.getMediaPath && child.getMediaPath() === target) return child;
    } catch (e) {}
    if (child.type === ProjectItemType.BIN) {
      var found = __agFindItemByPathOrName(child, target);
      if (found) return found;
    }
  }
  return null;
}

function __agFindOrCreateBin(rootBin, binName) {
  if (!binName) return rootBin;
  var i, child;
  for (i = 0; i < rootBin.children.numItems; i++) {
    child = rootBin.children[i];
    if (child.type === ProjectItemType.BIN && child.name === binName) {
      return child;
    }
  }
  return rootBin.createBin(binName);
}

function __agCollectItems(bin, depth, out) {
  if (!bin || !bin.children || depth > 5) return;
  for (var i = 0; i < bin.children.numItems; i++) {
    var item = bin.children[i];
    var mediaPath = "";
    try {
      if (item.getMediaPath) mediaPath = item.getMediaPath();
    } catch (e) {}
    out.push({
      name: item.name,
      nodeId: item.nodeId,
      type: item.type,
      mediaPath: mediaPath
    });
    if (item.type === ProjectItemType.BIN) {
      __agCollectItems(item, depth + 1, out);
    }
  }
}

function __agMakeTime(seconds) {
  var t = new Time();
  t.seconds = Number(seconds);
  return t;
}
`;

export function wrapExtendScript(bodyCode) {
  return `(function () {
${ES3_HELPERS}
  try {
    var __result = (function () {
${bodyCode}
    })();
    return __agToJson({ ok: true, result: __result });
  } catch (err) {
    return __agToJson({
      ok: false,
      error: err && err.message ? err.message : String(err),
      line: err && err.line ? err.line : null
    });
  }
})();`;
}

export function buildGetProjectInfoScript() {
  return wrapExtendScript(`
    if (!app.project) {
      throw new Error("No Premiere Pro project is currently open.");
    }
    var seqs = [];
    for (var i = 0; i < app.project.sequences.numSequences; i++) {
      var s = app.project.sequences[i];
      seqs.push({
        name: s.name,
        sequenceID: s.sequenceID,
        videoTracks: s.videoTracks.numTracks,
        audioTracks: s.audioTracks.numTracks,
        frameSizeHorizontal: s.frameSizeHorizontal,
        frameSizeVertical: s.frameSizeVertical,
        timebase: s.timebase
      });
    }
    var items = [];
    __agCollectItems(app.project.rootItem, 0, items);
    var activeSeq = app.project.activeSequence;
    return {
      appVersion: app.version,
      projectName: app.project.name,
      projectPath: app.project.path,
      activeSequenceName: activeSeq ? activeSeq.name : null,
      activeSequenceID: activeSeq ? activeSeq.sequenceID : null,
      sequences: seqs,
      projectItems: items
    };
  `);
}

export function buildGetTimelineStateScript() {
  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) {
      throw new Error("No active sequence is open in Premiere Pro.");
    }
    function readTracks(trackList, kind) {
      var result = [];
      for (var t = 0; t < trackList.numTracks; t++) {
        var tr = trackList[t];
        var clips = [];
        for (var c = 0; c < tr.clips.numItems; c++) {
          var clip = tr.clips[c];
          var mediaPath = "";
          try {
            if (clip.projectItem && clip.projectItem.getMediaPath) {
              mediaPath = clip.projectItem.getMediaPath();
            }
          } catch (e) {}
          clips.push({
            index: c,
            name: clip.name,
            nodeId: clip.nodeId,
            mediaPath: mediaPath,
            startSec: clip.start ? clip.start.seconds : 0,
            endSec: clip.end ? clip.end.seconds : 0,
            inPointSec: clip.inPoint ? clip.inPoint.seconds : 0,
            outPointSec: clip.outPoint ? clip.outPoint.seconds : 0,
            durationSec: clip.duration ? clip.duration.seconds : 0
          });
        }
        result.push({
          trackIndex: t,
          kind: kind,
          name: tr.name,
          isMuted: tr.isMuted ? tr.isMuted() : false,
          clips: clips
        });
      }
      return result;
    }

    var markers = [];
    if (seq.markers) {
      var m = seq.markers.getFirstMarker();
      while (m) {
        markers.push({
          name: m.name,
          comments: m.comments,
          startSec: m.start ? m.start.seconds : 0,
          endSec: m.end ? m.end.seconds : 0,
          type: m.type
        });
        m = seq.markers.getNextMarker(m);
      }
    }

    var playheadSec = 0;
    try {
      var pos = seq.getPlayerPosition();
      if (pos) playheadSec = pos.seconds;
    } catch (e) {}

    return {
      sequenceName: seq.name,
      sequenceID: seq.sequenceID,
      playheadSec: playheadSec,
      frameSizeHorizontal: seq.frameSizeHorizontal,
      frameSizeVertical: seq.frameSizeVertical,
      videoTracks: readTracks(seq.videoTracks, "video"),
      audioTracks: readTracks(seq.audioTracks, "audio"),
      markers: markers
    };
  `);
}

export function buildImportMediaScript({ filePaths, targetBinName, suppressUI = true }) {
  const pathsLit = JSON.stringify(filePaths);
  const binLit = JSON.stringify(targetBinName || "");
  const suppressLit = suppressUI ? "true" : "false";
  return wrapExtendScript(`
    if (!app.project) {
      throw new Error("No Premiere Pro project is currently open.");
    }
    var paths = ${pathsLit};
    var targetBin = __agFindOrCreateBin(app.project.rootItem, ${binLit});
    var imported = app.project.importFiles(paths, ${suppressLit}, targetBin, false);
    return {
      importedSuccess: imported,
      countRequested: paths.length,
      targetBin: targetBin.name
    };
  `);
}

export function buildAddClipToTimelineScript({
  itemIdentifier,
  trackType = "video",
  trackIndex = 0,
  startSec = 0,
  inPointSec = null,
  outPointSec = null,
  mode = "overwrite"
}) {
  const idLit = JSON.stringify(itemIdentifier);
  const modeLit = JSON.stringify(mode);
  const trackTypeLit = JSON.stringify(trackType);
  const trackIdxNum = Number(trackIndex) || 0;
  const startNum = Number(startSec) || 0;
  const inLit = inPointSec === null || inPointSec === undefined ? "null" : String(Number(inPointSec));
  const outLit = outPointSec === null || outPointSec === undefined ? "null" : String(Number(outPointSec));

  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) {
      throw new Error("No active sequence is open in Premiere Pro.");
    }
    var item = __agFindItemByPathOrName(app.project.rootItem, ${idLit});
    if (!item) {
      throw new Error("Project item not found: " + ${idLit});
    }
    if (${inLit} !== null) {
      item.setInPoint(${inLit}, 4);
    }
    if (${outLit} !== null) {
      item.setOutPoint(${outLit}, 4);
    }
    var tracks = (${trackTypeLit} === "audio") ? seq.audioTracks : seq.videoTracks;
    if (${trackIdxNum} < 0 || ${trackIdxNum} >= tracks.numTracks) {
      throw new Error("Track index out of range: " + ${trackIdxNum});
    }
    var track = tracks[${trackIdxNum}];
    var timeObj = __agMakeTime(${startNum});
    if (${modeLit} === "insert") {
      track.insertClip(item, timeObj);
    } else {
      track.overwriteClip(item, timeObj);
    }
    return {
      placedItem: item.name,
      trackType: ${trackTypeLit},
      trackIndex: ${trackIdxNum},
      startSec: ${startNum},
      mode: ${modeLit}
    };
  `);
}

export function buildCutAndTrimScript({
  action,
  trackType = "video",
  trackIndex = 0,
  clipIndex = 0,
  timeSec = 0,
  newStartSec = null,
  newEndSec = null,
  newInPointSec = null,
  newOutPointSec = null
}) {
  const actionLit = JSON.stringify(action);
  const trackTypeLit = JSON.stringify(trackType);
  const trackIdxNum = Number(trackIndex) || 0;
  const clipIdxNum = Number(clipIndex) || 0;
  const timeNum = Number(timeSec) || 0;
  const nStart = newStartSec === null || newStartSec === undefined ? "null" : String(Number(newStartSec));
  const nEnd = newEndSec === null || newEndSec === undefined ? "null" : String(Number(newEndSec));
  const nIn = newInPointSec === null || newInPointSec === undefined ? "null" : String(Number(newInPointSec));
  const nOut = newOutPointSec === null || newOutPointSec === undefined ? "null" : String(Number(newOutPointSec));

  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) {
      throw new Error("No active sequence is open in Premiere Pro.");
    }
    if (${actionLit} === "razor") {
      app.enableQE();
      var qeSeq = qe.project.getActiveSequence();
      if (!qeSeq) throw new Error("QE active sequence unavailable.");
      var qeTrack = (${trackTypeLit} === "audio")
        ? qeSeq.getAudioTrackAt(${trackIdxNum})
        : qeSeq.getVideoTrackAt(${trackIdxNum});
      if (!qeTrack) throw new Error("QE track not found at index " + ${trackIdxNum});
      var timecodeStr = __agMakeTime(${timeNum}).getFormatted(seq.getSettings().videoFrameRate, seq.getSettings().videoDisplayFormat);
      qeTrack.razor(timecodeStr);
      return { action: "razor", trackType: ${trackTypeLit}, trackIndex: ${trackIdxNum}, timeSec: ${timeNum}, timecode: timecodeStr };
    }

    var tracks = (${trackTypeLit} === "audio") ? seq.audioTracks : seq.videoTracks;
    var track = tracks[${trackIdxNum}];
    if (!track || ${clipIdxNum} >= track.clips.numItems) {
      throw new Error("Clip not found at track " + ${trackIdxNum} + ", index " + ${clipIdxNum});
    }
    var clip = track.clips[${clipIdxNum}];

    if (${actionLit} === "remove") {
      clip.remove(false, true);
      return { action: "remove", trackType: ${trackTypeLit}, trackIndex: ${trackIdxNum}, clipIndex: ${clipIdxNum} };
    }

    if (${nIn} !== null) clip.inPoint = __agMakeTime(${nIn});
    if (${nOut} !== null) clip.outPoint = __agMakeTime(${nOut});
    if (${nStart} !== null) clip.start = __agMakeTime(${nStart});
    if (${nEnd} !== null) clip.end = __agMakeTime(${nEnd});

    return {
      action: "trim",
      clipName: clip.name,
      startSec: clip.start.seconds,
      endSec: clip.end.seconds,
      inPointSec: clip.inPoint.seconds,
      outPointSec: clip.outPoint.seconds
    };
  `);
}

export function buildAddMarkersScript({ markers }) {
  const markersLit = JSON.stringify(markers);
  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) {
      throw new Error("No active sequence is open in Premiere Pro.");
    }
    var list = ${markersLit};
    var created = [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var m = seq.markers.createMarker(Number(item.timeSec) || 0);
      if (item.name) m.name = String(item.name);
      if (item.comments) m.comments = String(item.comments);
      if (typeof item.colorIndex === "number") m.setColorByIndex(item.colorIndex);
      if (typeof item.durationSec === "number" && item.durationSec > 0) {
        m.end = __agMakeTime((Number(item.timeSec) || 0) + item.durationSec);
      }
      created.push({ name: m.name, timeSec: m.start.seconds });
    }
    return { addedCount: created.length, markers: created };
  `);
}

export function buildSetClipTransformScript({
  trackType = "video",
  trackIndex = 0,
  clipIndex = 0,
  scale = null,
  positionX = null,
  positionY = null,
  rotation = null,
  opacity = null
}) {
  const trackTypeLit = JSON.stringify(trackType);
  const trackIdxNum = Number(trackIndex) || 0;
  const clipIdxNum = Number(clipIndex) || 0;
  const scaleLit = scale === null || scale === undefined ? "null" : String(Number(scale));
  const posXLit = positionX === null || positionX === undefined ? "null" : String(Number(positionX));
  const posYLit = positionY === null || positionY === undefined ? "null" : String(Number(positionY));
  const rotLit = rotation === null || rotation === undefined ? "null" : String(Number(rotation));
  const opLit = opacity === null || opacity === undefined ? "null" : String(Number(opacity));

  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) throw new Error("No active sequence is open in Premiere Pro.");
    var tracks = (${trackTypeLit} === "audio") ? seq.audioTracks : seq.videoTracks;
    var track = tracks[${trackIdxNum}];
    if (!track || ${clipIdxNum} >= track.clips.numItems) {
      throw new Error("Clip not found.");
    }
    var clip = track.clips[${clipIdxNum}];
    var updated = [];
    for (var c = 0; c < clip.components.numItems; c++) {
      var comp = clip.components[c];
      for (var p = 0; p < comp.properties.numItems; p++) {
        var prop = comp.properties[p];
        if (comp.displayName === "Motion") {
          if (prop.displayName === "Scale" && ${scaleLit} !== null) {
            prop.setValue(${scaleLit}, true);
            updated.push("Scale");
          }
          if (prop.displayName === "Rotation" && ${rotLit} !== null) {
            prop.setValue(${rotLit}, true);
            updated.push("Rotation");
          }
          if (prop.displayName === "Position" && (${posXLit} !== null || ${posYLit} !== null)) {
            var cur = prop.getValue();
            var nx = ${posXLit} !== null ? ${posXLit} : cur[0];
            var ny = ${posYLit} !== null ? ${posYLit} : cur[1];
            prop.setValue([nx, ny], true);
            updated.push("Position");
          }
        }
        if (comp.displayName === "Opacity" && prop.displayName === "Opacity" && ${opLit} !== null) {
          prop.setValue(${opLit}, true);
          updated.push("Opacity");
        }
      }
    }
    return { clipName: clip.name, updatedProperties: updated };
  `);
}

export function buildApplyTransitionOrEffectScript({
  kind = "videoTransition",
  effectName,
  trackType = "video",
  trackIndex = 0,
  clipIndex = 0,
  addToEnd = false
}) {
  const kindLit = JSON.stringify(kind);
  const nameLit = JSON.stringify(effectName);
  const trackTypeLit = JSON.stringify(trackType);
  const trackIdxNum = Number(trackIndex) || 0;
  const clipIdxNum = Number(clipIndex) || 0;
  const addToEndLit = addToEnd ? "true" : "false";

  return wrapExtendScript(`
    app.enableQE();
    var qeSeq = qe.project.getActiveSequence();
    if (!qeSeq) throw new Error("QE active sequence unavailable.");
    var qeTrack = (${trackTypeLit} === "audio")
      ? qeSeq.getAudioTrackAt(${trackIdxNum})
      : qeSeq.getVideoTrackAt(${trackIdxNum});
    if (!qeTrack) throw new Error("QE track not found.");
    var qeClip = qeTrack.getItemAt(${clipIdxNum});
    if (!qeClip) throw new Error("QE clip not found at index " + ${clipIdxNum});

    var applied = false;
    if (${kindLit} === "videoTransition") {
      var vt = qe.project.getVideoTransitionByName(${nameLit});
      if (!vt) throw new Error("Video transition not found: " + ${nameLit});
      qeClip.addTransition(vt, ${addToEndLit});
      applied = true;
    } else if (${kindLit} === "audioTransition") {
      var at = qe.project.getAudioTransitionByName(${nameLit});
      if (!at) throw new Error("Audio transition not found: " + ${nameLit});
      qeClip.addTransition(at, ${addToEndLit});
      applied = true;
    } else if (${kindLit} === "videoEffect") {
      var ve = qe.project.getVideoEffectByName(${nameLit});
      if (!ve) throw new Error("Video effect not found: " + ${nameLit});
      qeClip.addVideoEffect(ve);
      applied = true;
    } else if (${kindLit} === "audioEffect") {
      var ae = qe.project.getAudioEffectByName(${nameLit});
      if (!ae) throw new Error("Audio effect not found: " + ${nameLit});
      qeClip.addAudioEffect(ae);
      applied = true;
    } else {
      throw new Error("Unsupported kind: " + ${kindLit});
    }
    return { applied: applied, kind: ${kindLit}, effectName: ${nameLit} };
  `);
}

export function buildRelinkClipMediaScript({
  trackType = "video",
  trackIndex = 4,
  targetDirectory,
  matchPrefix = "",
  clipIndex = null
}) {
  const trackTypeLit = JSON.stringify(trackType);
  const trackIdxNum = Number(trackIndex) || 0;
  const dirLit = JSON.stringify(targetDirectory);
  const prefixLit = JSON.stringify(matchPrefix || "");
  const clipIdxLit = clipIndex === null || clipIndex === undefined ? "null" : String(Number(clipIndex));

  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) throw new Error("No active sequence is open in Premiere Pro.");
    var tracks = (${trackTypeLit} === "audio") ? seq.audioTracks : seq.videoTracks;
    var track = tracks[${trackIdxNum}];
    if (!track) throw new Error("Track not found at index " + ${trackIdxNum});

    var dir = ${dirLit};
    var sep = (dir.indexOf("/") !== -1 && dir.indexOf("\\\\") === -1) ? "/" : "\\\\";
    if (dir.charAt(dir.length - 1) !== "\\\\" && dir.charAt(dir.length - 1) !== "/") {
      dir += sep;
    }
    var prefix = ${prefixLit};
    var singleIdx = ${clipIdxLit};
    var seen = {};
    var updated = [];
    var skipped = [];

    for (var i = 0; i < track.clips.numItems; i++) {
      if (singleIdx !== null && i !== singleIdx) continue;
      var clip = track.clips[i];
      var pi = clip.projectItem;
      if (!pi) { skipped.push({ index: i, reason: "no projectItem" }); continue; }
      var name = pi.name || clip.name || "";
      if (prefix && name.indexOf(prefix) !== 0) continue;
      if (seen[pi.nodeId]) continue;
      var newPath = dir + name;
      var f = new File(newPath);
      if (!f.exists) {
        skipped.push({ index: i, name: name, reason: "file not found: " + newPath });
        continue;
      }
      var canChange = true;
      try { canChange = pi.canChangeMediaPath(); } catch (e) {}
      if (!canChange) {
        skipped.push({ index: i, name: name, reason: "canChangeMediaPath=false" });
        continue;
      }
      var ok = pi.changeMediaPath(newPath, true);
      seen[pi.nodeId] = true;
      updated.push({ index: i, name: name, changed: ok, newPath: pi.getMediaPath() });
    }
    return { updatedCount: updated.length, skippedCount: skipped.length, updated: updated, skipped: skipped };
  `);
}

export function buildSetAudioPropertiesScript({
  trackIndex = 0,
  clipIndex = null,
  volumeDb = null,
  muteTrack = null
}) {
  const trackIdxNum = Number(trackIndex) || 0;
  const clipIdxLit = clipIndex === null || clipIndex === undefined ? "null" : String(Number(clipIndex));
  const dbLit = volumeDb === null || volumeDb === undefined ? "null" : String(Number(volumeDb));
  const muteLit = muteTrack === null || muteTrack === undefined ? "null" : (muteTrack ? "true" : "false");

  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) throw new Error("No active sequence is open in Premiere Pro.");
    var track = seq.audioTracks[${trackIdxNum}];
    if (!track) throw new Error("Audio track not found at index " + ${trackIdxNum});

    var out = { trackIndex: ${trackIdxNum}, trackMuted: null, updatedClips: [] };
    if (${muteLit} !== null && track.setMute) {
      track.setMute(${muteLit} ? 1 : 0);
      out.trackMuted = ${muteLit};
    }

    if (${dbLit} !== null) {
      // Premiere Volume Level expects normalized amplitude around 0.1..1.0 where 0 dB ≈ 0.562341325190349 or linear gain
      // Compute linear ratio from dB relative to 0 dB reference (Premiere Level property uses 0.56234132519 for 0 dB or 1.0 depending on version; use Math.pow(10, db/20) * 0.56234132519 clamped)
      var targetDb = ${dbLit};
      var linear = Math.pow(10, targetDb / 20.0) * 0.562341325190349;
      if (linear < 0) linear = 0;
      if (linear > 1) linear = 1;
      var singleIdx = ${clipIdxLit};
      for (var i = 0; i < track.clips.numItems; i++) {
        if (singleIdx !== null && i !== singleIdx) continue;
        var clip = track.clips[i];
        for (var c = 0; c < clip.components.numItems; c++) {
          var comp = clip.components[c];
          if (comp.displayName === "Volume") {
            for (var p = 0; p < comp.properties.numItems; p++) {
              var prop = comp.properties[p];
              if (prop.displayName === "Level") {
                prop.setValue(linear, true);
                out.updatedClips.push({ index: i, name: clip.name, volumeDb: targetDb, rawLevel: linear });
              }
            }
          }
        }
      }
    }
    return out;
  `);
}

export function buildManageSequenceScript({
  action,
  sequenceName = "",
  targetName = ""
}) {
  const actionLit = JSON.stringify(action);
  const nameLit = JSON.stringify(sequenceName || "");
  const targetLit = JSON.stringify(targetName || "");

  return wrapExtendScript(`
    if (!app.project) throw new Error("No Premiere Pro project is currently open.");
    var act = ${actionLit};
    if (act === "duplicate") {
      var seq = app.project.activeSequence;
      if (!seq) throw new Error("No active sequence to duplicate.");
      var cloned = seq.clone();
      if (${nameLit} && cloned) {
        cloned.name = ${nameLit};
      }
      return { action: "duplicate", newSequenceName: cloned ? cloned.name : null, sequenceID: cloned ? cloned.sequenceID : null };
    }
    if (act === "switch") {
      var target = ${targetLit} || ${nameLit};
      for (var i = 0; i < app.project.sequences.numSequences; i++) {
        var s = app.project.sequences[i];
        if (s.name === target || s.sequenceID === target) {
          app.project.openSequence(s.sequenceID);
          app.project.activeSequence = s;
          return { action: "switch", activeSequenceName: s.name, sequenceID: s.sequenceID };
        }
      }
      throw new Error("Sequence not found: " + target);
    }
    if (act === "save") {
      app.project.save();
      return { action: "save", projectName: app.project.name, projectPath: app.project.path };
    }
    throw new Error("Unsupported sequence action: " + act);
  `);
}

export function buildPlayheadAndExportScript({
  action,
  timeSec = 0,
  outputPath = "",
  presetPath = ""
}) {
  const actionLit = JSON.stringify(action);
  const timeNum = Number(timeSec) || 0;
  const outLit = JSON.stringify(outputPath || "");
  const presetLit = JSON.stringify(presetPath || "");

  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) throw new Error("No active sequence is open in Premiere Pro.");
    var act = ${actionLit};
    if (act === "setPlayhead") {
      var t = __agMakeTime(${timeNum});
      seq.setPlayerPosition(t.ticks);
      var pos = seq.getPlayerPosition();
      return { action: "setPlayhead", playheadSec: pos ? pos.seconds : ${timeNum} };
    }
    if (act === "exportFrame") {
      var outFile = ${outLit};
      if (!outFile) throw new Error("outputPath is required for exportFrame.");
      if (${timeNum} >= 0) {
        seq.setPlayerPosition(__agMakeTime(${timeNum}).ticks);
      }
      var cur = seq.getPlayerPosition();
      var tc = cur.getFormatted(seq.getSettings().videoFrameRate, seq.getSettings().videoDisplayFormat);
      var ok = seq.exportFramePNG(tc, outFile);
      return { action: "exportFrame", timecode: tc, outputPath: outFile, exported: ok };
    }
    if (act === "exportSequence") {
      var outMedia = ${outLit};
      var preset = ${presetLit};
      if (!outMedia || !preset) throw new Error("outputPath and presetPath are required for exportSequence.");
      var res = seq.exportAsMediaDirect(outMedia, preset, app.encoder.ENCODE_ENTIRE);
      return { action: "exportSequence", outputPath: outMedia, presetPath: preset, result: res };
    }
    throw new Error("Unsupported action: " + act);
  `);
}

export function buildSetEffectPropertyScript({
  trackType = "video",
  trackIndex = 0,
  clipIndex = 0,
  effectName,
  propertyName = "",
  value = null
}) {
  const trackTypeLit = JSON.stringify(trackType);
  const trackIdxNum = Number(trackIndex) || 0;
  const clipIdxNum = Number(clipIndex) || 0;
  const effLit = JSON.stringify(effectName);
  const propLit = JSON.stringify(propertyName || "");
  const valLit = value === null || value === undefined ? "null" : JSON.stringify(value);

  return wrapExtendScript(`
    var seq = app.project.activeSequence;
    if (!seq) throw new Error("No active sequence is open in Premiere Pro.");
    var tracks = (${trackTypeLit} === "audio") ? seq.audioTracks : seq.videoTracks;
    var track = tracks[${trackIdxNum}];
    if (!track || ${clipIdxNum} >= track.clips.numItems) throw new Error("Clip not found.");
    var clip = track.clips[${clipIdxNum}];

    var targetComp = null;
    for (var c = 0; c < clip.components.numItems; c++) {
      if (clip.components[c].displayName === ${effLit}) {
        targetComp = clip.components[c];
        break;
      }
    }
    if (!targetComp) throw new Error("Effect not found on clip: " + ${effLit});

    var props = [];
    var updated = false;
    var newVal = ${valLit};
    for (var p = 0; p < targetComp.properties.numItems; p++) {
      var pr = targetComp.properties[p];
      var curVal = null;
      try { curVal = pr.getValue(); } catch (e) {}
      if (${propLit} && pr.displayName === ${propLit} && newVal !== null) {
        if (newVal instanceof Array && newVal.length === 4 && pr.setColorValue) {
          pr.setColorValue(newVal[0], newVal[1], newVal[2], newVal[3], true);
        } else {
          pr.setValue(newVal, true);
        }
        updated = true;
        try { curVal = pr.getValue(); } catch (e2) {}
      }
      props.push({ name: pr.displayName, value: curVal });
    }
    return { clipName: clip.name, effectName: ${effLit}, updated: updated, properties: props };
  `);
}

export function buildBatchColorCaptionsScript({
  trackIndex = 4,
  mode = "hls",
  hue = 0,
  lightness = 0,
  saturation = 0,
  tintHex = "#00E5FF",
  tintAmount = 100
}) {
  const trackIdxNum = Number(trackIndex) || 0;
  const modeLit = JSON.stringify(mode);
  const hueNum = Number(hue) || 0;
  const lightNum = Number(lightness) || 0;
  const satNum = Number(saturation) || 0;
  const tintHexLit = JSON.stringify(tintHex || "#00E5FF");
  const amtNum = Number(tintAmount);

  return wrapExtendScript(`
    app.enableQE();
    var seq = app.project.activeSequence;
    var qeSeq = qe.project.getActiveSequence();
    if (!seq || !qeSeq) throw new Error("Active sequence or QE sequence unavailable.");
    var track = seq.videoTracks[${trackIdxNum}];
    var qeTrack = qeSeq.getVideoTrackAt(${trackIdxNum});
    if (!track || !qeTrack) throw new Error("Video track not found at index " + ${trackIdxNum});

    function parseHex(h) {
      h = String(h).replace("#", "");
      if (h.length !== 6) return [255, 255, 255];
      return [
        parseInt(h.substring(0, 2), 16),
        parseInt(h.substring(2, 4), 16),
        parseInt(h.substring(4, 6), 16)
      ];
    }

    var effectName = (${modeLit} === "tint") ? "Tint" : "Color Balance (HLS)";
    var qeEff = qe.project.getVideoEffectByName(effectName);
    if (${modeLit} !== "reset" && !qeEff) {
      throw new Error("Effect not available in Premiere: " + effectName);
    }

    var rgb = parseHex(${tintHexLit});
    var processed = 0;

    for (var i = 0; i < track.clips.numItems; i++) {
      var clip = track.clips[i];
      if (${modeLit} === "reset") {
        for (var c = clip.components.numItems - 1; c >= 0; c--) {
          var dn = clip.components[c].displayName;
          if (dn === "Color Balance (HLS)" || dn === "Tint") {
            try { clip.components[c].remove(); } catch (e) {}
          }
        }
        processed++;
        continue;
      }

      var comp = null;
      for (var c2 = 0; c2 < clip.components.numItems; c2++) {
        if (clip.components[c2].displayName === effectName) {
          comp = clip.components[c2];
          break;
        }
      }
      if (!comp) {
        var qeClip = qeTrack.getItemAt(i);
        if (qeClip) {
          qeClip.addVideoEffect(qeEff);
          for (var c3 = 0; c3 < clip.components.numItems; c3++) {
            if (clip.components[c3].displayName === effectName) {
              comp = clip.components[c3];
              break;
            }
          }
        }
      }
      if (!comp) continue;

      for (var p = 0; p < comp.properties.numItems; p++) {
        var pr = comp.properties[p];
        if (${modeLit} === "hls") {
          if (pr.displayName === "Hue") pr.setValue(${hueNum}, true);
          if (pr.displayName === "Lightness") pr.setValue(${lightNum}, true);
          if (pr.displayName === "Saturation") pr.setValue(${satNum}, true);
        } else if (${modeLit} === "tint") {
          if (pr.displayName === "Map White To" && pr.setColorValue) {
            pr.setColorValue(255, rgb[0], rgb[1], rgb[2], true);
          }
          if (pr.displayName === "Amount to Tint") {
            pr.setValue(${isNaN(amtNum) ? 100 : amtNum}, true);
          }
        }
      }
      processed++;
    }
    return { trackIndex: ${trackIdxNum}, mode: ${modeLit}, processedClips: processed };
  `);
}
