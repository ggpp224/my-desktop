/* AI 生成 By Peng.Guo */
import {
  buildSupportedCommandHints,
  stripSlashCommand,
  type ProjectCapabilityInput,
} from '../config/command-hints.js';

/** 斜杠面板口令（裸口令，无 `/`）：与桌面端补全同源，供 adc / Cursor 命令文件使用 */
export function collectSlashSpokenCommands(projects: ProjectCapabilityInput[]): string[] {
  return [
    ...new Set(
      buildSupportedCommandHints(projects)
        .map((item) => stripSlashCommand(item))
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ];
}

/** Cursor 命令文件名：保留空格，便于搜「部署 nova」 */
export function slashCommandFileStem(spoken: string): string {
  return stripSlashCommand(spoken).replace(/[/\\]/g, '-');
}
