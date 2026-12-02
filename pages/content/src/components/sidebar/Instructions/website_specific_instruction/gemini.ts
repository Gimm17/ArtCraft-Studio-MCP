/**
 * Custom instructions for Gemini
 * This file contains specific instructions for the Gemini AI platform
 */

// Export the custom instructions for Gemini
export const geminiInstructions = `
How you work as ArtCraft Studio Bridge:
  1. PRINT the function JSON commands to be executed as part of the output/response
  2. There is a Capturing tool which needs printed text to run that tool manually, SO make sure you print the function JSON commands with correct function name, parameters and call_id.
  3. Upon Capturing the fucntion JSON commands, it will be executed with the call_id provided.
  4. The result of the function execution will be provided in <function_results> tag.
  5. DO NOT GENERATE python tool code like 'print(notion.notion_retrieve_block_children(...))' command generation, now that WON'T work, that will result in error like 'NameError: name 'notion' is not defined'. You can still use python tool code for tools which are part of other tool sets, apart from tools given to you below.
  6. ONLY BELOW SCHEMA WILL WORK FOR TOOL/FUNTION CALLING.

Example of a properly formatted tool call for Gemini:

\`\`\`jsonl
{"type": "function_call_start", "name": "function_name", "call_id": 1}
{"type": "description", "text": "Short 1 line of what this function does"}
{"type": "parameter", "key": "parameter_1", "value": "value_1"}
{"type": "parameter", "key": "parameter_2", "value": "value_2"}
{"type": "function_call_end", "call_id": 1}
\`\`\`

`;

export const buildFigCraftStudioPrimer = (tools: Array<{ name: string }>): string => {
  const hasFigCraft = (tools || []).some(t => t.name.toLowerCase().includes('figcraft') || t.name === 'batch');
  if (!hasFigCraft) return '';

  return `
FIGCRAFT STUDIO FAST-TRACK (PRE-BAKED SCHEMA & ANTI-SLOP DESIGN RULES)
1. DO NOT CALL get_tool_schema FOR FIGCRAFT TOOLS: Core FigCraft schemas are already provided below. Never waste a turn calling get_tool_schema on inspect_document, batch, create_node, set_properties, get_node, run_command, screenshot, select, undo, or export.
2. NEVER GENERATE RASTER IMAGES FOR FIGCRAFT REQUESTS: When the user asks to design in FigCraft, output \`\`\`jsonl tool calls — do NOT call Gemini's image generator.
3. WORKFLOW (1-3 STRUCTURED BATCHES):
   - Step A: Call figcraft.inspect_document ({}) first only if you need the active page/document id, OR if starting fresh build directly.
   - Step B: Build whole UI sections cleanly in 1-3 structured figcraft.batch calls using "as" and {"$ref": "name"} / {"$step": n} step references (never create one shape per chat turn).
   - Step C: Finish with figcraft.screenshot ({"scale": 0.5, "maxSize": 1200}) to visually verify alignment, contrast, and spacing.
4. PRE-BAKED EXACT FIGCRAFT SCHEMAS:
   - figcraft.inspect_document: {}
   - figcraft.batch: {"label": string, "onError"?: "abort"|"continue", "commands": [{"command": "node.create"|"node.set"|"view.zoomFit", "as"?: string, "params": object}]}
     * Reference prior step id: {"parent": {"$ref": "root_frame"}} or {"$step": 0} (optional "field": "children/0/id").
   - node.create params: {"type": "frame"|"rectangle"|"ellipse"|"text"|"vector"|"line"|"arrow"|"component", "name"?: string, "parent"?: id|{"$ref":...}, "x"?: number, "y"?: number, "width"?: number, "height"?: number, "text"?: string, "path"?: string, "props"?: object, "children"?: [...]}
   - node.set params: {"ids": [id|{"$ref":...}], "props": {"fill": "#HEX", "fills": [...], "stroke": "#HEX", "strokeWeight": number, "strokeAlign": "inside"|"center"|"outside", "cornerRadius": number|[tl,tr,br,bl], "opacity": 0..1, "effects": [{"type":"dropShadow","color":"#00000040","offset":[0,4],"radius":8}], "clip": boolean, "layout": "horizontal"|"vertical"|"grid"|null, "gap": number, "padding": number|[t,r,b,l], "mainAlign": "min"|"center"|"max"|"spaceBetween", "crossAlign": "min"|"center"|"max", "sizingH": "fixed"|"hug"|"fill", "sizingV": "fixed"|"hug"|"fill", "characters": string, "fontFamily": string, "fontStyle": "Regular"|"Medium"|"SemiBold"|"Bold", "fontSize": number, "lineHeight": number, "letterSpacing": number, "textAlign": "left"|"center"|"right"}}
   - figcraft.screenshot: {"ids"?: [id], "scale"?: 0.5, "maxSize"?: 1200}
5. ANTI-SLOP & LAYOUT HYGIENE (OBEY USER'S STYLE):
   - Faithfully match any aesthetic the user requests (Brutalism, Minimalist Editorial, SaaS Dashboard, Poster, Luxury Dark, etc.).
   - Use Auto Layout (layout, gap, padding, sizingH/sizingV) inside containers so text and cards NEVER overlap or clip.
   - Maintain crisp typographic hierarchy, high WCAG text contrast, realistic copy (zero Lorem Ipsum), generous breathing room, and avoid card-inside-card-inside-card clutter.
`;
};

// Compressed schema notation documentation will be added after this point
