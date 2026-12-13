// Generates Final Cut Pro 7 XML (.xml) readable by Adobe Premiere Pro (File -> Import).
// Useful as a fallback/offline timeline proxy when assembling rough cuts or multi-track edits.

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toFileUrl(filePath) {
  const normalized = String(filePath).replace(/\\/g, "/");
  if (/^[A-Za-z]:\//.test(normalized)) {
    return "file://localhost/" + encodeURI(normalized);
  }
  return "file://localhost" + encodeURI(normalized.startsWith("/") ? normalized : "/" + normalized);
}

export function buildFcpXml({
  sequenceName = "Antigravity Edit Sequence",
  fps = 30,
  width = 1920,
  height = 1080,
  videoClips = [],
  audioClips = []
}) {
  const timebase = Math.round(fps);
  const toFrames = (sec) => Math.max(0, Math.round((Number(sec) || 0) * timebase));

  let maxEndFrame = 0;
  for (const c of [...videoClips, ...audioClips]) {
    const endF = toFrames(c.endSec ?? ((c.startSec || 0) + (c.durationSec || 5)));
    if (endF > maxEndFrame) maxEndFrame = endF;
  }

  const groupByTrack = (clips) => {
    const map = new Map();
    for (const c of clips) {
      const idx = Number(c.trackIndex || 0);
      if (!map.has(idx)) map.set(idx, []);
      map.get(idx).push(c);
    }
    if (map.size === 0) map.set(0, []);
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  };

  let clipCounter = 1;
  let fileCounter = 1;

  const renderClipItem = (c, mediaType) => {
    const clipId = `clipitem-${clipCounter++}`;
    const fileId = `file-${fileCounter++}`;
    const startF = toFrames(c.startSec || 0);
    const inF = toFrames(c.inPointSec || 0);
    const durationF = toFrames(c.durationSec ?? ((c.endSec ?? 5) - (c.startSec || 0)));
    const endF = startF + durationF;
    const outF = inF + durationF;
    const fileDurationF = Math.max(outF, toFrames(c.sourceDurationSec || outF / timebase));
    const name = escapeXml(c.name || `Clip ${clipCounter}`);
    const pathUrl = escapeXml(toFileUrl(c.mediaPath || ""));

    return `          <clipitem id="${clipId}">
            <name>${name}</name>
            <enabled>TRUE</enabled>
            <duration>${fileDurationF}</duration>
            <rate><timebase>${timebase}</timebase><ntsc>FALSE</ntsc></rate>
            <start>${startF}</start>
            <end>${endF}</end>
            <in>${inF}</in>
            <out>${outF}</out>
            <file id="${fileId}">
              <name>${name}</name>
              <pathurl>${pathUrl}</pathurl>
              <rate><timebase>${timebase}</timebase><ntsc>FALSE</ntsc></rate>
              <duration>${fileDurationF}</duration>
              <media>
                ${mediaType === "video"
                  ? `<video><samplecharacteristics><width>${width}</width><height>${height}</height></samplecharacteristics></video>`
                  : `<audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></audio>`}
              </media>
            </file>
          </clipitem>`;
  };

  const videoTracksXml = groupByTrack(videoClips)
    .map(([, clips]) => `        <track>\n${clips.map((c) => renderClipItem(c, "video")).join("\n")}\n          <enabled>TRUE</enabled>\n          <locked>FALSE</locked>\n        </track>`)
    .join("\n");

  const audioTracksXml = groupByTrack(audioClips)
    .map(([, clips]) => `        <track>\n${clips.map((c) => renderClipItem(c, "audio")).join("\n")}\n          <enabled>TRUE</enabled>\n          <locked>FALSE</locked>\n        </track>`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
  <sequence>
    <name>${escapeXml(sequenceName)}</name>
    <duration>${maxEndFrame}</duration>
    <rate>
      <timebase>${timebase}</timebase>
      <ntsc>FALSE</ntsc>
    </rate>
    <media>
      <video>
        <format>
          <samplecharacteristics>
            <rate><timebase>${timebase}</timebase><ntsc>FALSE</ntsc></rate>
            <width>${width}</width>
            <height>${height}</height>
            <anamorphic>FALSE</anamorphic>
            <pixelaspectratio>square</pixelaspectratio>
            <fielddominance>none</fielddominance>
          </samplecharacteristics>
        </format>
${videoTracksXml}
      </video>
      <audio>
        <numOutputChannels>2</numOutputChannels>
        <format>
          <samplecharacteristics>
            <depth>16</depth>
            <samplerate>48000</samplerate>
          </samplecharacteristics>
        </format>
${audioTracksXml}
      </audio>
    </media>
  </sequence>
</xmeml>
`;
}
