import readline from "node:readline";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BridgeManager } from "./lib/bridge-manager.mjs";
import {
  buildGetProjectInfoScript,
  buildGetTimelineStateScript,
  buildImportMediaScript,
  buildAddClipToTimelineScript,
  buildCutAndTrimScript,
  buildAddMarkersScript,
  buildSetClipTransformScript,
  buildApplyTransitionOrEffectScript,
  buildRelinkClipMediaScript,
  buildSetAudioPropertiesScript,
  buildManageSequenceScript,
  buildPlayheadAndExportScript,
  buildSetEffectPropertyScript,
  buildBatchColorCaptionsScript,
  wrapExtendScript
} from "./lib/extendscript-builders.mjs";
import { buildFcpXml } from "./lib/fcp-xml-builder.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_DIR = path.resolve(__dirname, "..");
const BRIDGE_PORT = Number(process.env.ANTIGRAVITY_EDIT_PORT || 47821);

const bridge = new BridgeManager({ baseDir: __dirname, port: BRIDGE_PORT });
bridge.start();

const TOOLS = [
  {
    name: "premiere_bridge_status",
    description:
      "Check whether Adobe Premiere Pro (CEP panel or ExtendScript file runner) is connected to the Antigravity Edit bridge.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: "premiere_get_project_info",
    description:
      "Inspect the currently open Premiere Pro project: app version, project name/path, sequences, active sequence, and project bin items.",
    inputSchema: {
      type: "object",
      properties: {
        timeoutMs: { type: "number", description: "Optional wait timeout in ms." }
      },
      additionalProperties: false
    }
  },
  {
    name: "premiere_get_timeline_state",
    description:
      "Read the active Premiere Pro sequence timeline: playhead position, video/audio tracks, placed clips (start/end/in/out/mediaPath), and markers.",
    inputSchema: {
      type: "object",
      properties: {
        timeoutMs: { type: "number", description: "Optional wait timeout in ms." }
      },
      additionalProperties: false
    }
  },
  {
    name: "premiere_import_media",
    description:
      "Import video, audio, image, or subtitle (.srt) files into the open Premiere Pro project, optionally into a specific bin.",
    inputSchema: {
      type: "object",
      properties: {
        filePaths: {
          type: "array",
          items: { type: "string" },
          description: "Absolute file paths to import into Premiere Pro."
        },
        targetBinName: {
          type: "string",
          description: "Optional bin name to create/use inside the root project bin."
        },
        suppressUI: { type: "boolean", default: true },
        timeoutMs: { type: "number" }
      },
      required: ["filePaths"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_add_clip_to_timeline",
    description:
      "Place a project item onto a video or audio track on the active Premiere Pro sequence at a given start time (seconds), with optional in/out trim points.",
    inputSchema: {
      type: "object",
      properties: {
        itemIdentifier: {
          type: "string",
          description: "Clip name, nodeId, or full media path of an item in the Premiere project."
        },
        trackType: { type: "string", enum: ["video", "audio"], default: "video" },
        trackIndex: { type: "number", description: "0-based track index (0 = V1 or A1).", default: 0 },
        startSec: { type: "number", description: "Timeline placement start time in seconds.", default: 0 },
        inPointSec: { type: "number", description: "Optional source in-point in seconds." },
        outPointSec: { type: "number", description: "Optional source out-point in seconds." },
        mode: { type: "string", enum: ["overwrite", "insert"], default: "overwrite" },
        timeoutMs: { type: "number" }
      },
      required: ["itemIdentifier"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_cut_and_trim",
    description:
      "Perform razor cuts, clip trimming (start/end/inPoint/outPoint), or clip removal on the active Premiere Pro sequence.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["razor", "trim", "remove"] },
        trackType: { type: "string", enum: ["video", "audio"], default: "video" },
        trackIndex: { type: "number", default: 0 },
        clipIndex: { type: "number", default: 0 },
        timeSec: { type: "number", description: "Razor cut timestamp in seconds (when action='razor')." },
        newStartSec: { type: "number" },
        newEndSec: { type: "number" },
        newInPointSec: { type: "number" },
        newOutPointSec: { type: "number" },
        timeoutMs: { type: "number" }
      },
      required: ["action"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_add_markers",
    description:
      "Add timeline markers (name, comments, colorIndex, optional durationSec) at specified timestamps on the active sequence.",
    inputSchema: {
      type: "object",
      properties: {
        markers: {
          type: "array",
          items: {
            type: "object",
            properties: {
              timeSec: { type: "number" },
              name: { type: "string" },
              comments: { type: "string" },
              colorIndex: { type: "number" },
              durationSec: { type: "number" }
            },
            required: ["timeSec"]
          }
        },
        timeoutMs: { type: "number" }
      },
      required: ["markers"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_set_clip_transform",
    description:
      "Adjust Motion (Scale, Position X/Y normalized 0..1, Rotation) and Opacity on a timeline clip.",
    inputSchema: {
      type: "object",
      properties: {
        trackType: { type: "string", enum: ["video", "audio"], default: "video" },
        trackIndex: { type: "number", default: 0 },
        clipIndex: { type: "number", default: 0 },
        scale: { type: "number", description: "Scale percentage, e.g. 100 or 120." },
        positionX: { type: "number", description: "Normalized X position (0.5 is center)." },
        positionY: { type: "number", description: "Normalized Y position (0.5 is center)." },
        rotation: { type: "number", description: "Rotation angle in degrees." },
        opacity: { type: "number", description: "Opacity 0..100." },
        timeoutMs: { type: "number" }
      },
      additionalProperties: false
    }
  },
  {
    name: "premiere_apply_transition_or_effect",
    description:
      "Apply a Premiere Pro video/audio transition or effect by name using QE DOM on a specified clip.",
    inputSchema: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["videoTransition", "audioTransition", "videoEffect", "audioEffect"],
          default: "videoTransition"
        },
        effectName: {
          type: "string",
          description: "Exact Premiere effect/transition name, e.g. 'Cross Dissolve', 'Constant Power'."
        },
        trackType: { type: "string", enum: ["video", "audio"], default: "video" },
        trackIndex: { type: "number", default: 0 },
        clipIndex: { type: "number", default: 0 },
        addToEnd: { type: "boolean", default: false },
        timeoutMs: { type: "number" }
      },
      required: ["effectName"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_execute_extendscript",
    description:
      "Execute custom ES3 ExtendScript code directly inside Premiere Pro via the bridge. Return a value from the body to receive it as JSON.",
    inputSchema: {
      type: "object",
      properties: {
        scriptBody: {
          type: "string",
          description:
            "ES3 ExtendScript body (inside an IIFE with try/catch). Use `return ...;` to send data back."
        },
        rawScript: {
          type: "string",
          description:
            "Optional complete standalone ExtendScript string if you do not want the standard wrapper."
        },
        timeoutMs: { type: "number" }
      },
      additionalProperties: false
    }
  },
  {
    name: "premiere_generate_fcp_xml",
    description:
      "Generate a Premiere Pro compatible Final Cut Pro 7 XML (.xml) sequence file in the workspace for direct import (File -> Import).",
    inputSchema: {
      type: "object",
      properties: {
        outputFileName: { type: "string", default: "antigravity_timeline.xml" },
        sequenceName: { type: "string", default: "Antigravity Edit Sequence" },
        fps: { type: "number", default: 30 },
        width: { type: "number", default: 1920 },
        height: { type: "number", default: 1080 },
        videoClips: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              mediaPath: { type: "string" },
              trackIndex: { type: "number", default: 0 },
              startSec: { type: "number" },
              endSec: { type: "number" },
              durationSec: { type: "number" },
              inPointSec: { type: "number", default: 0 },
              sourceDurationSec: { type: "number" }
            },
            required: ["mediaPath", "startSec"]
          }
        },
        audioClips: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              mediaPath: { type: "string" },
              trackIndex: { type: "number", default: 0 },
              startSec: { type: "number" },
              endSec: { type: "number" },
              durationSec: { type: "number" },
              inPointSec: { type: "number", default: 0 },
              sourceDurationSec: { type: "number" }
            },
            required: ["mediaPath", "startSec"]
          }
        }
      },
      required: ["videoClips"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_relink_clip_media",
    description:
      "Relink media file paths for clips on a video/audio track to matching filenames in a target directory (preserves all cuts, timings, and keyframes).",
    inputSchema: {
      type: "object",
      properties: {
        trackType: { type: "string", enum: ["video", "audio"], default: "video" },
        trackIndex: { type: "number", description: "0-based track index (4 = Video 5).", default: 4 },
        targetDirectory: { type: "string", description: "Absolute directory containing replacement files with matching filenames." },
        matchPrefix: { type: "string", description: "Optional filename prefix filter (e.g. 'cap_').", default: "" },
        clipIndex: { type: "number", description: "Optional single clip index; omit to relink all matching clips on track." },
        timeoutMs: { type: "number" }
      },
      required: ["targetDirectory"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_set_audio_properties",
    description:
      "Set audio clip volume level in dB (e.g. -25 for BGM, -18 for SFX, 0 for dialogue) and/or mute/unmute an audio track.",
    inputSchema: {
      type: "object",
      properties: {
        trackIndex: { type: "number", description: "0-based audio track index (0 = A1).", default: 0 },
        clipIndex: { type: "number", description: "Optional single clip index; omit to update all clips on the track." },
        volumeDb: { type: "number", description: "Target volume in dB (e.g. -25, -18, 0, +3)." },
        muteTrack: { type: "boolean", description: "Optional mute (true) or unmute (false) state for the track." },
        timeoutMs: { type: "number" }
      },
      additionalProperties: false
    }
  },
  {
    name: "premiere_manage_sequence",
    description:
      "Duplicate the active sequence for backup, switch active sequence by name/ID, or save the Premiere Pro project.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["duplicate", "switch", "save"] },
        sequenceName: { type: "string", description: "New sequence name (for duplicate) or target name (for switch)." },
        targetName: { type: "string", description: "Target sequence name or sequenceID (for switch)." },
        timeoutMs: { type: "number" }
      },
      required: ["action"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_playhead_and_export",
    description:
      "Move playhead to a timestamp, export a PNG frame at playhead, or export the active sequence using an .epr preset.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["setPlayhead", "exportFrame", "exportSequence"] },
        timeSec: { type: "number", description: "Timestamp in seconds for setPlayhead or exportFrame.", default: 0 },
        outputPath: { type: "string", description: "Output file path for exportFrame (.png) or exportSequence (.mp4)." },
        presetPath: { type: "string", description: "Adobe Media Encoder .epr preset path for exportSequence." },
        timeoutMs: { type: "number" }
      },
      required: ["action"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_set_effect_property",
    description:
      "Inspect or update properties of any applied effect on a clip (e.g., Tint, Color Balance (HLS), Lumetri Color, Gaussian Blur, Drop Shadow).",
    inputSchema: {
      type: "object",
      properties: {
        trackType: { type: "string", enum: ["video", "audio"], default: "video" },
        trackIndex: { type: "number", default: 0 },
        clipIndex: { type: "number", default: 0 },
        effectName: { type: "string", description: "Display name of the applied effect on the clip." },
        propertyName: { type: "string", description: "Property displayName to update; omit to inspect all properties." },
        value: { description: "New scalar number or [A, R, G, B] color array." },
        timeoutMs: { type: "number" }
      },
      required: ["effectName"],
      additionalProperties: false
    }
  },
  {
    name: "premiere_batch_color_captions",
    description:
      "Instantly recolor all caption PNGs on a video track inside Premiere Pro using Color Balance (HLS) hue shift, Tint color mapping, or reset to original.",
    inputSchema: {
      type: "object",
      properties: {
        trackIndex: { type: "number", description: "0-based caption video track index (4 = Video 5).", default: 4 },
        mode: { type: "string", enum: ["hls", "tint", "reset"], default: "hls" },
        hue: { type: "number", description: "Hue angle shift (-180..180) in 'hls' mode (shifts yellow while keeping white intact).", default: 0 },
        lightness: { type: "number", description: "Lightness adjustment (-100..100) in 'hls' mode.", default: 0 },
        saturation: { type: "number", description: "Saturation adjustment (-100..100) in 'hls' mode.", default: 0 },
        tintHex: { type: "string", description: "Hex color (e.g. '#00E5FF') in 'tint' mode.", default: "#00E5FF" },
        tintAmount: { type: "number", description: "Tint amount 0..100 in 'tint' mode.", default: 100 },
        timeoutMs: { type: "number" }
      },
      additionalProperties: false
    }
  }
];

async function handleToolCall(name, args = {}) {
  switch (name) {
    case "premiere_bridge_status":
      return bridge.getStatus();

    case "premiere_get_project_info":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildGetProjectInfoScript(),
        timeoutMs: args.timeoutMs
      });

    case "premiere_get_timeline_state":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildGetTimelineStateScript(),
        timeoutMs: args.timeoutMs
      });

    case "premiere_import_media":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildImportMediaScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_add_clip_to_timeline":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildAddClipToTimelineScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_cut_and_trim":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildCutAndTrimScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_add_markers":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildAddMarkersScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_set_clip_transform":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildSetClipTransformScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_apply_transition_or_effect":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildApplyTransitionOrEffectScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_execute_extendscript": {
      const script = args.rawScript
        ? String(args.rawScript)
        : wrapExtendScript(String(args.scriptBody || "return null;"));
      return bridge.enqueueAndRun({
        toolName: name,
        script,
        timeoutMs: args.timeoutMs
      });
    }

    case "premiere_generate_fcp_xml": {
      const fileName = path.basename(args.outputFileName || "antigravity_timeline.xml");
      const outDir = path.join(WORKSPACE_DIR, "antigravity-edit", "exports");
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, fileName);
      const xml = buildFcpXml(args);
      fs.writeFileSync(outPath, xml, "utf8");
      return {
        ok: true,
        outputPath: outPath,
        videoClipCount: (args.videoClips || []).length,
        audioClipCount: (args.audioClips || []).length
      };
    }

    case "premiere_relink_clip_media":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildRelinkClipMediaScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_set_audio_properties":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildSetAudioPropertiesScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_manage_sequence":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildManageSequenceScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_playhead_and_export":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildPlayheadAndExportScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_set_effect_property":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildSetEffectPropertyScript(args),
        timeoutMs: args.timeoutMs
      });

    case "premiere_batch_color_captions":
      return bridge.enqueueAndRun({
        toolName: name,
        script: buildBatchColorCaptionsScript(args),
        timeoutMs: args.timeoutMs
      });

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function sendJsonRpc(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let req;
  try {
    req = JSON.parse(trimmed);
  } catch (err) {
    sendJsonRpc({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: `Parse error: ${err.message}` }
    });
    return;
  }

  // Notifications have no id
  if (req.id === undefined || req.id === null) {
    return;
  }

  try {
    if (req.method === "initialize") {
      const clientProto = req.params?.protocolVersion || "2024-11-05";
      sendJsonRpc({
        jsonrpc: "2.0",
        id: req.id,
        result: {
          protocolVersion: clientProto,
          capabilities: { tools: {} },
          serverInfo: { name: "antigravity-edit", version: "1.0.0" }
        }
      });
      return;
    }

    if (req.method === "ping") {
      sendJsonRpc({ jsonrpc: "2.0", id: req.id, result: {} });
      return;
    }

    if (req.method === "tools/list") {
      sendJsonRpc({
        jsonrpc: "2.0",
        id: req.id,
        result: { tools: TOOLS }
      });
      return;
    }

    if (req.method === "tools/call") {
      const toolName = req.params?.name;
      const toolArgs = req.params?.arguments || {};
      const data = await handleToolCall(toolName, toolArgs);
      sendJsonRpc({
        jsonrpc: "2.0",
        id: req.id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          isError: Boolean(data && data.response && data.response.ok === false)
        }
      });
      return;
    }

    sendJsonRpc({
      jsonrpc: "2.0",
      id: req.id,
      error: { code: -32601, message: `Method not found: ${req.method}` }
    });
  } catch (err) {
    sendJsonRpc({
      jsonrpc: "2.0",
      id: req.id,
      error: { code: -32000, message: err.message || String(err) }
    });
  }
});

rl.on("close", () => {
  bridge.stop();
  process.exit(0);
});

process.on("SIGINT", () => {
  bridge.stop();
  process.exit(0);
});
