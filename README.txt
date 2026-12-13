================================================================================
  PREMIERE PRO ANTIGRAVITY MCP SERVER + PLUGIN (PORTABLE INSTALL PACKAGE)
================================================================================

This folder contains everything needed to install and run the Antigravity Edit
Premiere Pro MCP Server (17 tools) and Premiere Pro Plugin on another Windows PC.

--------------------------------------------------------------------------------
1. WHAT IS INSIDE THIS FOLDER
--------------------------------------------------------------------------------
- Premiere-Pro-Antigravity-MCP-Setup.exe
    One-click Windows installer (.exe). Embeds both the upgraded 17-tool MCP
    Server and the Adobe Premiere Pro CEP Bridge Plugin (AntigravityEditBridge),
    enables Adobe PlayerDebugMode in the registry, and can auto-update your
    Antigravity mcp_config.json.

- plugins\AntigravityEditBridge\
    The Adobe Premiere Pro CEP Extension folder (manual backup copy).

- plugins\premiere-pro-mcp-uxp-1.33.0-direct.ccx
    Optional UXP plugin package (v1.33.0) for Adobe Creative Cloud Desktop
    (Premiere Pro 25.6+) if you also use the premiere-pro-mcp npm server.

- mcp-server\
    Standalone Node.js MCP server source files (zero npm install needed!).

--------------------------------------------------------------------------------
2. REQUIREMENTS ON THE NEW PC
--------------------------------------------------------------------------------
1. Windows 10 or Windows 11 (64-bit)
2. Node.js 20+ installed (https://nodejs.org)
3. Adobe Premiere Pro (2020 - 2026+)

--------------------------------------------------------------------------------
3. QUICK INSTALL (RECOMMENDED - USING THE .EXE)
--------------------------------------------------------------------------------
Step 1: Copy this entire "Premiere Pro Antigravity MCP Server" folder (or just
        Premiere-Pro-Antigravity-MCP-Setup.exe) to the new PC.
Step 2: Close Adobe Premiere Pro completely.
Step 3: Double-click "Premiere-Pro-Antigravity-MCP-Setup.exe".
Step 4: Keep all 3 checkboxes checked (MCP Server, CEP Plugin, Auto-configure
        Antigravity) and click "Install Now".
Step 5: Open Adobe Premiere Pro -> open any project -> go to:
        Window -> Extensions -> Antigravity Edit Bridge
        (Verify the panel status shows "Online" when Antigravity is running.)
Step 6: Restart Antigravity (or your MCP client) and ask:
        "Check premiere_bridge_status"

--------------------------------------------------------------------------------
4. MANUAL MCP CONFIG (IF NEEDED FOR ANTIGRAVITY / CLAUDE / CURSOR)
--------------------------------------------------------------------------------
Add this to: C:\Users\<YOUR_USER>\.gemini\config\mcp_config.json
(Replace <INSTALL_DIR> with the folder where you installed the MCP server,
e.g. C:\\Users\\YourName\\PremiereProAntigravityMCP\\mcp-server.mjs)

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

--------------------------------------------------------------------------------
5. OPTIONAL: UXP PLUGIN (.CCX) INSTALLATION
--------------------------------------------------------------------------------
If you also want the UXP plugin for premiere-pro-mcp (npm):
1. Double-click plugins\premiere-pro-mcp-uxp-1.33.0-direct.ccx (opens via Adobe
   Creative Cloud Desktop) OR install via Adobe Unified Plugin Installer.
2. Install the npm server on the new PC:
   npm install -g premiere-pro-mcp

--------------------------------------------------------------------------------
6. ALL 17 MCP TOOLS INCLUDED IN ANTIGRAVITY-EDIT
--------------------------------------------------------------------------------
Core Timeline & Project Tools:
  1. premiere_bridge_status           - Check live HTTP & File bridge status
  2. premiere_get_project_info        - Inspect project, sequences & bins
  3. premiere_get_timeline_state      - Read tracks, clips, timings & markers
  4. premiere_import_media            - Import videos/audio/images/SRT into bins
  5. premiere_add_clip_to_timeline    - Place/insert/overwrite clips on tracks
  6. premiere_cut_and_trim            - Razor cut, trim in/out/start/end, remove
  7. premiere_add_markers             - Add named/colored timeline markers
  8. premiere_set_clip_transform      - Set Scale, Position, Rotation, Opacity
  9. premiere_apply_transition_or_effect - Apply transitions & effects via QE
 10. premiere_execute_extendscript    - Run custom ES3 ExtendScript live
 11. premiere_generate_fcp_xml        - Export Final Cut Pro 7 XML timelines

Newly Added Pro Editing Tools:
 12. premiere_relink_clip_media       - Relink track clips to updated files/folders
                                        without losing cuts or timing
 13. premiere_set_audio_properties    - Set clip audio level in dB & mute tracks
 14. premiere_manage_sequence         - Duplicate sequence (backup), switch, save
 15. premiere_playhead_and_export     - Move playhead, export PNG frame, export MP4
 16. premiere_set_effect_property     - Inspect & update effect properties
 17. premiere_batch_color_captions    - Instantly recolor all caption clips on a
                                        track (HLS hue shift, Tint, or Reset)

--------------------------------------------------------------------------------
7. HOW TO CHANGE CAPTION COLORS ANYTIME
--------------------------------------------------------------------------------
Method A (Instant inside Premiere Pro - NO re-render needed):
  - Ask Antigravity: "Change caption colors to cyan/orange/pink using
    premiere_batch_color_captions" (uses Color Balance HLS or Tint across V5).
  - Or manually in Premiere Pro:
    1. Apply Effects -> Color Correction -> "Change to Color" (or "Color
       Balance (HLS)") onto cap_01.png on Video 5.
    2. Adjust the color / Hue slider until you like it.
    3. Copy cap_01.png (Ctrl+C), select cap_02..cap_28, right-click ->
       Paste Attributes (check Effects).
       (Pro tip: Or Nest cap_01..cap_28 first, then apply color once!)

Method B (Regenerate crisp PNG captions with custom colors):
  - Double-click ag_edit_2_assets\Change_Caption_Colors.bat to pick preset
    colors or open the Windows Color Picker and regenerate all 28 PNGs.

--------------------------------------------------------------------------------
8. TROUBLESHOOTING
--------------------------------------------------------------------------------
- Panel not showing in Premiere Pro?
  Make sure Premiere Pro was restarted after running the setup, and check
  Window -> Extensions -> Antigravity Edit Bridge.
- Status says "Waiting for Antigravity"?
  Check that Node.js is installed (`node -v` in CMD) and mcp_config.json
  points to the exact mcp-server.mjs path, then restart Antigravity.
- Dual Bridge: Uses HTTP on http://127.0.0.1:47821 + automatic File Queue
  fallback in the bridge\ folder.
================================================================================
