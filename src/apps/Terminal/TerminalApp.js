import { BaseApp } from '../BaseApp.js';
import { AudioController } from '../../core/AudioController.js';
import { stateManager } from '../../core/StateManager.js';
import { dataLoader } from '../../core/DataLoader.js';
import { eventBus } from '../../core/EventBus.js';
import { TemplateLoader } from '../../services/TemplateLoader.js';

const TERMINAL_SHELL_TEMPLATE_PATH = 'src/apps/Terminal/TerminalApp.html';

const COMMAND_HELP = {
    help: { usage: 'help [command]', desc: '列出所有可用命令，或查看指定命令的详细用法。', category: 'Shell' },
    ls: { usage: 'ls', desc: '列出当前案件目录文件及锁定状态。', category: 'Shell' },
    clear: { usage: 'clear', desc: '清除终端输出。', category: 'Shell' },
    scan: { usage: 'scan [target]', desc: '扫描 IP、MAC 地址或实体标识符以获取元数据。', category: 'Shell' },
    unzip: { usage: 'unzip [file]', desc: '解压通过 ls 找到的归档文件。', category: 'Shell' },
    decrypt: { usage: 'decrypt [file] [password]', desc: '解密 ls 列出的锁定文件。密码可从案件证据中查找。', category: 'Investigation' },
    trace: { usage: 'trace [reference-id]', desc: '追踪转账、宏注册或中继的来源。参考编号可在案件证据中找到。', category: 'Investigation' },
    netstat: { usage: 'netstat [flag]', desc: '检查活动网络连接和外部路由状态。', category: 'Investigation' },
    archive: { usage: 'archive query --manifest [id]', desc: '按编号在记录档案中查询清单。', category: 'Investigation' },
    mapresolve: { usage: 'mapresolve [code]', desc: '根据地图数据解析路线或位置代码。', category: 'Investigation' }
};

export class TerminalApp extends BaseApp {
    constructor(id, title, width, height, windowManager) {
        super(id, title, width, height, windowManager);
        const caseData = stateManager.get('caseData');
        this.fileSystem = caseData?.terminalFiles || {};
        this.scanData = caseData?.terminalScans || {};
        this.outputHistory = [
            "KestrelOS SECURE KERNEL v4.1.0",
            "建立加密握手…… SUCCESS（成功）。",
            "输入 'help' 查看可用命令。"
        ];

        const operatorName = stateManager.get('operator_name');
        const slug = operatorName
            ? operatorName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'operator'
            : 'operator';

        this.promptLabel = `${slug}@offset:~$`;
    }

    render() {
        if (this.element) return this.element;
        super.render(); 

        const contentArea = this.element.querySelector('.window-content');
        if (contentArea) {
            contentArea.classList.add('app-content-area--flex');
            const template = TemplateLoader.getSync(TERMINAL_SHELL_TEMPLATE_PATH);
            contentArea.innerHTML = template
                .replaceAll('{{id}}', this.id)
                .replace('{{promptLabel}}', this.promptLabel);

            this._renderOutput();
            this._bindAppEvents();
        }
        return this.element;
    }

    _renderOutput() {
        const outputEl = this.element.querySelector(`#term-output-${this.id}`);
        if (!outputEl) return;
        outputEl.innerHTML = this.outputHistory.map(entry => this._renderLine(entry)).join('');
        outputEl.scrollTop = outputEl.scrollHeight;
    }

    // Escape HTML entities
    _escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // Render single output line
    _renderLine(entry) {
        if (entry && typeof entry === 'object') {
            switch (entry.type) {
                case 'header':
                    return `<div style="color: var(--term-blue); font-weight: 600; letter-spacing: 0.5px; line-height: 1.4; margin-top: 4px;">${entry.text}</div>`;
                case 'muted':
                    return `<div style="color: var(--term-muted); line-height: 1.4;">${entry.text}</div>`;
                case 'cmd':
                    return `<div style="line-height: 1.4;"><span style="color: var(--term-cyan);">${entry.cmd}</span>${entry.desc ? `<span style="color: var(--term-fg);"> — ${entry.desc}</span>` : ''}</div>`;
                default:
                    return `<div style="color: var(--term-fg); line-height: 1.4;">${entry.text || ''}</div>`;
            }
        }

        const line = String(entry);
        let color = "var(--term-fg)";
        if (line.includes("SUCCESS") || line.includes("EXTRACTED") || line.includes("DECRYPTED")) color = "var(--term-green-bright)";
        if (line.includes("ERR") || line.includes("DENIED") || line.includes("ACCESS")) color = "var(--term-red)";
        if (line.startsWith(this.promptLabel)) color = "var(--term-green)";

        // Player-typed commands (echoed lines, "Command not recognized: '<cmd>'",
        // scan target names, etc.) flow into this branch as plain strings, so
        // the text must be HTML-escaped before it reaches innerHTML — color
        // classification above runs on the raw string, but what's rendered
        // is always the escaped version.
        return `<div style="color: ${color}; line-height: 1.4;">${this._escapeHtml(line)}</div>`;
    }

    _bindAppEvents() {
        const inputEl = this.element.querySelector(`#term-input-${this.id}`);
        if (!inputEl) return;

        inputEl.focus();

        inputEl.addEventListener('input', () => {
            if (stateManager.get('os_settings')?.keypressClick !== false) AudioController.keyPress();
        });

        inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const command = inputEl.value.trim();
                if (command) {
                    this.outputHistory.push(`${this.promptLabel} ${command}`);
                    this._executeCommand(command);
                    inputEl.value = '';
                    this._renderOutput();
                    // bootKey() is tuned for the boot sequence's rapid,
                    // near-silent per-character typing texture (12ms blip
                    // at very low volume) — reusing it here for command
                    // submission made the terminal seem silent. click() is
                    // the same audible cue every other discrete action uses.
                    AudioController.click();
                }
            }
        });
    }

    _executeCommand(rawCmd) {
        const matchedPuzzle = dataLoader.checkTerminalCommand(rawCmd);
        if (matchedPuzzle) {
            this._resolvePuzzle(matchedPuzzle);
            return;
        }

        const args = rawCmd.split(' ').filter(Boolean);
        const cmd = args[0].toLowerCase();

        switch (cmd) {
            case 'help':
                if (args[1]) {
                    this._showCommandHelp(args[1].toLowerCase());
                } else {
                    this._showAllCommands();
                }
                break;
            case 'clear':
                this.outputHistory = [];
                break;
            case 'ls':
                const files = Object.keys(this.fileSystem);
                if (files.length === 0) {
                    this.outputHistory.push("目录为空。");
                } else {
                    files.forEach(f => {
                        const fileObj = this.fileSystem[f];
                        const isLocked = fileObj.locked;
                        const status = isLocked ? "[ENCRYPTED]" : "[UNLOCKED]";
                        this.outputHistory.push(`${f.padEnd(20)} ${status}`);
                    });
                }
                break;
            case 'scan':
                const target = args[1];
                if (!target) {
                    this.outputHistory.push("用法：scan [target-ip-or-id]");
                } else if (this.scanData[target]) {
                    this.outputHistory.push(`正在扫描 ${target}……`);
                    this.outputHistory.push(this.scanData[target]);
                } else {
                    this.outputHistory.push(`正在扫描 ${target}……未发现可用遥测信息。`);
                }
                break;
            default:
                this.outputHistory.push(`无法识别命令：'${cmd}'。输入 'help' 查看可用命令。`);
                break;
        }
    }

    _showAllCommands() {
        this.outputHistory.push({ type: 'header', text: '可用命令' });
        this.outputHistory.push({ type: 'muted', text: '输入 "help <command>" 查看详细用法和示例。' });
        Object.entries(COMMAND_HELP).forEach(([cmd, meta]) => {
            this.outputHistory.push({ type: 'cmd', cmd: meta.usage.padEnd(24), desc: meta.desc });
        });
    }

    _showCommandHelp(cmdName) {
        const meta = COMMAND_HELP[cmdName];
        if (!meta) {
            this.outputHistory.push(`没有 '${cmdName}' 的详细帮助。输入 'help' 列出命令。`);
            return;
        }
        this.outputHistory.push({ type: 'header', text: `帮助：${cmdName.toUpperCase()}` });
        this.outputHistory.push({ type: 'cmd', cmd: `用法：${meta.usage}` });
        this.outputHistory.push({ type: 'muted', text: meta.desc });
    }

    _resolvePuzzle(puzzle) {
        // Case puzzle data only ever sets `resultingFlag` (see every
        // case JSON + Forensics/Media/Help's handling of the same field).
        // unlocksDocument/unlocksThread/unlocksApp referenced non-existent
        // StateManager methods and no case data has ever set them.
        if (puzzle.resultingFlag) stateManager.unlockFlag(puzzle.resultingFlag);

        if (puzzle.successOutput) {
            this.outputHistory.push(puzzle.successOutput);
        } else {
            this.outputHistory.push("命令已接受。正在解密……完成。");
        }
        eventBus.emit('TERMINAL_DECRYPT_SUCCESS', { puzzleId: puzzle.id });
    }
}
