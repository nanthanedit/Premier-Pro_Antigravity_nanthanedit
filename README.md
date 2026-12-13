# Premiere Pro Antigravity MCP Server & Plugin

Portable Windows installer (`.exe`), **17-tool Node.js MCP Server**, and **Adobe Premiere Pro CEP / UXP Bridge Plugins** for AI-assisted video editing with Antigravity, Claude Desktop, and Cursor.

## What's Inside

- `Premiere-Pro-Antigravity-MCP-Setup.exe` — One-click Windows installer (embeds the MCP server + `AntigravityEditBridge` CEP plugin, enables Adobe `PlayerDebugMode`, and updates `mcp_config.json`).
- `plugins/AntigravityEditBridge/` — Adobe Premiere Pro CEP Extension (HTTP `:47821` + File Queue dual bridge).
- `plugins/premiere-pro-mcp-uxp-1.33.0-direct.ccx` — Optional UXP plugin for Premiere Pro 25.6+ via Creative Cloud Desktop.
- `mcp-server/` — Zero-dependency Node.js MCP server (`mcp-server.mjs` + `lib/`).
- `README.txt` — Full offline setup & troubleshooting guide.

## Requirements

- Windows 10 / 11 (64-bit)
- [Node.js 20+](https://nodejs.org/)
- Adobe Premiere Pro (2020–2026+)

## Quick Install

1. Close Adobe Premiere Pro completely.
2. Run **`Premiere-Pro-Antigravity-MCP-Setup.exe`** and click **Install Now**.
3. Open Premiere Pro -> **Window -> Extensions -> Antigravity Edit Bridge**.
4. Restart Antigravity (or your MCP client) and verify with `premiere_bridge_status`.

## Manual `mcp_config.json`

```json
{
  "mcpServers": {
    "antigravity-edit": {
      "command": "node",
      "args": [
        "C:\\Users\\<YOUR_USER>\\PremiereProAntigravityMCP\\mcp-server.mjs"
      ]
    }
  }
}
```

## Included 17 MCP Tools

- **Project & Timeline:** `premiere_bridge_status`, `premiere_get_project_info`, `premiere_get_timeline_state`, `premiere_manage_sequence`, `premiere_playhead_and_export`
- **Media & Cuts:** `premiere_import_media`, `premiere_add_clip_to_timeline`, `premiere_cut_and_trim`, `premiere_relink_clip_media`, `premiere_add_markers`
- **Transform, Effects & Color:** `premiere_set_clip_transform`, `premiere_apply_transition_or_effect`, `premiere_set_effect_property`, `premiere_batch_color_captions`
- **Audio & Advanced:** `premiere_set_audio_properties`, `premiere_execute_extendscript`, `premiere_generate_fcp_xml`
