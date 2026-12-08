import { BaseApp } from '../BaseApp.js';
import { stateManager } from '../../core/StateManager.js';
import { dataLoader } from '../../core/DataLoader.js';
import { AudioController } from '../../core/AudioController.js';
import { eventBus } from '../../core/EventBus.js';
import { TemplateLoader } from '../../services/TemplateLoader.js';

const HELP_SHELL_TEMPLATE_PATH = 'src/apps/Help/HelpApp.html';

const APP_LABELS = {
    'case-files': '案件资料', 'messages': '消息', 'suspects': '嫌疑人',
    'locker': '证据库', 'media': '媒体查看器', 'cctv': '监控录像',
    'timeline': '时间线分析', 'map': '调查地图', 'forensics': '取证实验室',
    'network': '网络观察器', 'terminal': '系统终端', 'notes': '调查笔记',
    'archive': '档案', 'settings': '设置', 'submit': '提交报告'
};

const APP_BLURBS = {
    'case-files': '官方案件档案，包含事件摘要、背景及调查附件。',
    'messages': '案件相关人员之间的通信记录，请逐条查阅，包括较早的消息。',
    'suspects': '嫌疑人档案及其与其他人物、证据之间的关联。',
    'locker': '已收集的实体和数字证据，发现线索时自动记录。',
    'media': '案件照片及其他媒体，请仔细检查画面中的细节。',
    'cctv': '案件相关的监控画面，可将时间戳与时间线交叉核对。',
    'timeline': '按时间排序的事件记录，用于发现证词中的空白或矛盾。',
    'map': '在地图上查看与调查有关的位置。',
    'forensics': '实验室分析结果，包括指纹、样本和其他技术发现。',
    'network': '案件相关的网络与流量活动，用于追查技术线索。',
    'terminal': '模拟命令行终端。输入 help 查看当前案件可用命令。',
    'notes': '你的个人调查草稿，不会被评分，可自由记录推理。',
    'archive': '已结案记录，只读。',
    'settings': '壁纸、桌面网格、音效及其他系统偏好设置。',
    'submit': '提交调查结论：选择嫌疑人及能够证明其责任的证据。'
};

export class HelpApp extends BaseApp {
    constructor(id, title, width, height, windowManager) {
        super(id, title, width, height, windowManager);
        this.minWidth = 420;
        this.minHeight = 420;

        this.activeTab = 'case';

        this._tutorialConfirming = false;
        this._tutorialRevealed = false;
    }

    render() {
        if (this.element) return this.element;
        super.render();

        const contentArea = this.element.querySelector('.window-content');
        contentArea.classList.add('app-content-area--flex');
        const template = TemplateLoader.getSync(HELP_SHELL_TEMPLATE_PATH);
        contentArea.innerHTML = template.replaceAll('{{id}}', this.id);

        this.element.querySelectorAll(`#help-tabs-${this.id} .help-tab-btn`).forEach(btn => {
            btn.addEventListener('click', () => {
                if (AudioController.click) AudioController.click();
                this.activeTab = btn.dataset.tab;
                this._renderBody();
            });
        });

        this._renderBody();
        return this.element;
    }

    refresh({ resetTutorial = true } = {}) {
        if (this.element) {
            if (resetTutorial) {
                this._tutorialConfirming = false;
                this._tutorialRevealed = false;
            }
            this._renderBody();
        }
    }

    _renderTabState() {
        this.element.querySelectorAll(`#help-tabs-${this.id} .help-tab-btn`).forEach(btn => {
            const isActive = btn.dataset.tab === this.activeTab;
            btn.style.background = isActive ? 'var(--accent-blue)' : 'transparent';
            btn.style.color = isActive ? '#fff' : 'var(--text-secondary)';
            btn.style.borderColor = isActive ? 'var(--accent-blue)' : 'var(--border-subtle)';
        });
    }

    _caseId() {
        return stateManager.get('currentCase') || 'case001';
    }

    _caseNumberLabel(caseId) {
        const m = /case0*(\d+)/i.exec(caseId || '');
        const num = m ? m[1].padStart(3, '0') : '???';
        return `案件 ${num}`;
    }

    _hintLevel() {
        const levels = stateManager.get('help_hint_level') || {};
        return levels[this._caseId()] || 0;
    }

    _bumpHintLevel() {
        const levels = { ...(stateManager.get('help_hint_level') || {}) };
        const caseId = this._caseId();
        levels[caseId] = Math.min((levels[caseId] || 0) + 1, 3);
        stateManager.set('help_hint_level', levels);
    }

    _renderBody() {
        const body = this.element.querySelector(`#help-body-${this.id}`);
        if (!body) return;
        this._renderTabState();

        if (this.activeTab === 'system') {
            this._renderSystemGuide(body);
            return;
        }

        this._renderCaseGuide(body);
    }

        _computeStage(caseData) {
        const evidence = dataLoader.getEvidence() || caseData.evidence || [];
        const puzzles = dataLoader.getPuzzles() || caseData.puzzles || [];
        const seen = stateManager.get('seen_evidence') || [];

        const unlocked = evidence.filter(e => !e.requiredFlag || stateManager.hasFlag(e.requiredFlag));
        const locked = evidence.filter(e => e.requiredFlag && !stateManager.hasFlag(e.requiredFlag));
        const unread = unlocked.filter(e => !seen.includes(e.id));

        const unsolvedPuzzles = puzzles.filter(p => p.resultingFlag && !stateManager.hasFlag(p.resultingFlag));
        const solvedPuzzles = puzzles.filter(p => p.resultingFlag && stateManager.hasFlag(p.resultingFlag));

        let stage;
        if (unread.length > 0) {

            stage = 'unread';
        } else if (unsolvedPuzzles.length > 0) {
            stage = 'puzzle';
        } else if (locked.length > 0) {

            stage = 'followup';
        } else {
            stage = 'ready';
        }

        return { stage, evidence, unlocked, locked, unread, unsolvedPuzzles, solvedPuzzles, seen };
    }

    _renderCaseGuide(body) {
        const caseData = stateManager.get('caseData');

        if (!caseData) {
            body.innerHTML = `<div style="color: var(--text-muted);">尚未加载调查任务。</div>`;
            return;
        }

        const beats = dataLoader.getNarrativeBeats() || caseData.narrativeBeats || {};
        const pos = this._computeStage(caseData);
        const hintLevel = this._hintLevel();
        const hints = this._buildHints(pos, beats, hintLevel);

        body.innerHTML = `
            <div style="color: var(--accent-blue); font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 4px;">${this._caseNumberLabel(caseData.id)}</div>
            <h2 style="margin: 0 0 20px 0; color: var(--text-primary); font-size: 20px;">${caseData.title || caseData.id}</h2>

            ${this._section('下一步目标', this._objectiveText(pos))}

            ${this._section('已解锁证据', pos.unlocked.length
                ? `<ul style="margin:0; padding-left: 18px; line-height:1.7;">${pos.unlocked.map(e => `<li>${e.title}${pos.seen.includes(e.id) ? '' : ' <span style="font-size:10px; color: var(--accent-blue); text-transform:uppercase; letter-spacing:0.5px;">· 尚未查阅</span>'}</li>`).join('')}</ul>`
                : `<div style="color: var(--text-muted); font-style: italic;">尚无已解锁证据。</div>`)}

            ${this._section('待解锁证据', pos.locked.length
                ? `<ul style="margin:0; padding-left: 18px; line-height:1.7; color: var(--text-secondary);">${pos.locked.map(e => `<li>${e.title}</li>`).join('')}</ul>`
                : `<div style="color: var(--status-success);">本案已知证据均已解锁。</div>`)}

            ${this._section('提示', `
                <div style="line-height:1.7; color: var(--text-secondary);">${hints.text}</div>
                ${hints.canReveal
                    ? `<button class="os-button" id="btn-reveal-hint-${this.id}" style="margin-top: 12px;">显示下一条提示 (${hintLevel}/3)</button>`
                    : `<div style="margin-top:10px; font-size: 11px; color: var(--text-muted); text-transform: uppercase; letter-spacing: 1px;">本阶段提示已全部显示。</div>`}
            `)}

            ${this._section('完整教程', this._renderTutorialSection(caseData, pos))}

            ${beats.onSubmitSuccess ? this._section('重要发现', `<div style="color: var(--text-muted); font-style: italic;">${beats.onSubmitSuccess}</div>`) : ''}
        `;

        const revealBtn = body.querySelector(`#btn-reveal-hint-${this.id}`);
        if (revealBtn) {
            revealBtn.addEventListener('click', () => {
                if (AudioController.click) AudioController.click();
                this._bumpHintLevel();
                eventBus.emit('HELP_HINT_REVEALED', {});
                this._renderBody();
            });
        }

        this._bindTutorialControls(body, caseData, pos);
    }

    _objectiveText(pos) {
        if (pos.stage === 'unread') {
            const next = pos.unread[0];
            return `仍有尚未查阅的证据，请先在案件资料（或消息、媒体）中查看「${next.title}」。`;
        }
        if (pos.stage === 'puzzle') {
            return `当前可用证据均已查阅。下一步需要执行某项操作，通常是终端命令，或使用取证模块分析已有线索。`;
        }
        if (pos.stage === 'followup') {
            return `当前可执行的任务均已完成，但仍有证据未解锁。请重新检查本案相关工具及现有线索，寻找解锁方法。`;
        }
        return `所有可见证据已获取并查阅。打开提交报告，梳理因果链，选择证据指向的嫌疑人及能够证明其责任的证据。`;
    }

    _section(title, innerHtml) {
        return `
            <div style="margin-bottom: 22px;">
                <div style="font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 8px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 6px;">${title}</div>
                ${innerHtml}
            </div>
        `;
    }

        _buildHints(pos, beats, level) {
        const tiers = [];

        if (pos.stage === 'unread') {
            const next = pos.unread[0];
            tiers.push(`应用中还有未读证据，请先打开「${next.title}」，再寻找新线索。`);
            tiers.push(`先查阅案件资料，再检查消息和媒体；未读线索通常能帮助推进调查。`);
            tiers.push(`具体线索：「${next.title}」${pos.unread.length > 1 ? `（另有 ${pos.unread.length - 1} 项待查阅）` : ''}。`);
        } else if (pos.stage === 'puzzle') {
            const puzzle = pos.unsolvedPuzzles[0];
            const cmd = puzzle?.triggerCommand || '';
            const verb = cmd.split(' ')[0] || 'a command';
            tiers.push(`重新查阅现有线索，其中可能包含终端或某个取证模块的使用提示。`);
            tiers.push(`此处需要使用终端。尝试对已发现的线索执行「${verb}」类命令。`);
            tiers.push(cmd
                ? `确切命令： <code style="background: rgba(255,255,255,0.06); padding: 2px 6px; border-radius: 3px;">${cmd}</code>`
                : `遇到困难时，重新查阅案件资料中各文档的关联线索，其中一项是关键。`);
        } else if (pos.stage === 'followup') {
            const target = pos.locked[0];
            tiers.push(`「${target.title}」仍未解锁。已有线索中包含所需工具或密钥。`);
            tiers.push(`检查所有已解锁应用中的未读或未分析内容，这项证据的触发条件不在终端谜题列表内。`);
            tiers.push(`重点检查取证实验室及需要调整亮度或缩放才能发现线索的媒体。「${target.title}」需要通过此类操作解锁，而非终端命令。`);
        } else {
            tiers.push(`所有证据均已解锁并查阅，可以提交报告。`);
            tiers.push(`打开提交报告，选择证据指向的嫌疑人。`);
            tiers.push(`选择真正能够证明该嫌疑人责任的证据，而不只是最近发现的线索。`);
        }

        const text = tiers.slice(0, Math.max(level, 0) + 1).map((t, i) => `<div style="margin-bottom: 8px;"><strong style="color: var(--accent-blue);">提示 ${i + 1}：</strong> ${t}</div>`).join('');
        return { text, canReveal: level < tiers.length - 1 };
    }

    // Render full-spoiler walkthrough section
    _renderTutorialSection(caseData, pos) {
        if (this._tutorialConfirming) {
            return `
                <div style="border: 1px solid var(--status-warning); padding: 14px; background: rgba(255,180,0,0.06);">
                    <div style="color: var(--text-primary); margin-bottom: 12px; line-height:1.6;">
                        这将揭示本案完整解法，包括嫌疑人和需要提交的确切证据。确定继续吗？
                    </div>
                    <div style="display:flex; gap: 10px;">
                        <button class="os-button" id="btn-tutorial-yes-${this.id}">是，显示答案</button>
                        <button class="os-button" id="btn-tutorial-no-${this.id}">否，返回</button>
                    </div>
                </div>
            `;
        }

        if (!this._tutorialRevealed) {
            return `
                <div style="color: var(--text-secondary); line-height:1.7; margin-bottom: 12px;">
                    上方提示不会直接揭晓答案，但本节会逐步展示完整解法，包括责任人。
                </div>
                <button class="os-button" id="btn-tutorial-open-${this.id}">显示完整解法</button>
            `;
        }

        return this._buildFullTutorial(caseData, pos);
    }

    _bindTutorialControls(body, caseData, pos) {
        const openBtn = body.querySelector(`#btn-tutorial-open-${this.id}`);
        if (openBtn) {
            openBtn.addEventListener('click', () => {
                if (AudioController.click) AudioController.click();
                this._tutorialConfirming = true;
                this._renderBody();
            });
        }
        const yesBtn = body.querySelector(`#btn-tutorial-yes-${this.id}`);
        if (yesBtn) {
            yesBtn.addEventListener('click', () => {
                if (AudioController.click) AudioController.click();
                this._tutorialConfirming = false;
                this._tutorialRevealed = true;
                this._renderBody();
            });
        }
        const noBtn = body.querySelector(`#btn-tutorial-no-${this.id}`);
        if (noBtn) {
            noBtn.addEventListener('click', () => {
                if (AudioController.click) AudioController.click();
                this._tutorialConfirming = false;
                this._renderBody();
            });
        }
    }

    _buildFullTutorial(caseData, pos) {
        const evidence = pos.evidence;
        const puzzles = dataLoader.getPuzzles() || caseData.puzzles || [];
        const solution = dataLoader.getSolution ? dataLoader.getSolution() : caseData.solution;
        const suspects = caseData.suspects || [];
        const culprit = suspects.find(s => s.id === (solution?.culpritId));

        const evidenceSteps = evidence.map((e, i) => `
            <li style="margin-bottom:6px;"><strong>${e.title}</strong>${e.requiredFlag ? ` <span style="color: var(--text-muted); font-size:11px;">(解锁条件： ${e.requiredFlag})</span>` : ''}</li>
        `).join('');

        const puzzleSteps = puzzles.length
            ? puzzles.map(p => `<li style="margin-bottom:6px;">终端：<code style="background: rgba(255,255,255,0.06); padding: 2px 6px; border-radius: 3px;">${p.triggerCommand}</code></li>`).join('')
            : `<li style="color: var(--text-muted);">本案没有终端谜题，需通过取证或媒体线索推进。</li>`;

        const recoverEntries = Object.entries(caseData.forensics?.recover || {});
        const recoverSteps = recoverEntries.length
            ? recoverEntries.map(([fileId, v]) => `<li style="margin-bottom:6px;">取证实验室 &gt; RECOVER：文件编号 <code>${fileId}</code>, 密钥 <code>${v.recoveryKey}</code></li>`).join('')
            : '';

        const evidenceIdList = Array.isArray(solution?.evidenceIds) ? solution.evidenceIds : [solution?.evidenceId].filter(Boolean);
        const solutionEvidenceTitles = evidenceIdList.map(id => {
            const found = evidence.find(e => e.id === id);
            return found ? found.title : id;
        });

        return `
            <div style="border: 1px solid var(--status-success); padding: 14px; background: rgba(46,204,113,0.05);">
                <div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; color: var(--status-success); margin-bottom:10px;">完整解题步骤</div>

                <div style="color: var(--text-secondary); font-size:12px; text-transform:uppercase; letter-spacing:0.5px; margin: 10px 0 4px;">1. 证据（按解锁顺序）</div>
                <ul style="margin:0; padding-left:18px; line-height:1.6; color: var(--text-primary);">${evidenceSteps}</ul>

                <div style="color: var(--text-secondary); font-size:12px; text-transform:uppercase; letter-spacing:0.5px; margin: 14px 0 4px;">2. 终端命令</div>
                <ul style="margin:0; padding-left:18px; line-height:1.6; color: var(--text-primary);">${puzzleSteps}</ul>

                ${recoverSteps ? `
                <div style="color: var(--text-secondary); font-size:12px; text-transform:uppercase; letter-spacing:0.5px; margin: 14px 0 4px;">3. 取证分析</div>
                <ul style="margin:0; padding-left:18px; line-height:1.6; color: var(--text-primary);">${recoverSteps}</ul>
                ` : ''}

                <div style="color: var(--text-secondary); font-size:12px; text-transform:uppercase; letter-spacing:0.5px; margin: 14px 0 4px;">${recoverSteps ? '4' : '3'}. 提交报告</div>
                <div style="color: var(--text-primary); line-height:1.6;">
                    嫌疑人：<strong>${culprit ? culprit.name : (solution?.culpritId || '—')}</strong><br>
                    证据：<strong>${solutionEvidenceTitles.join(', ') || '—'}</strong>
                </div>
            </div>
        `;
    }

    // Render general OS & application system guide
    _renderSystemGuide(body) {
        const appRows = Object.keys(APP_LABELS).map(id => `
            <div style="display:flex; gap:10px; padding: 8px 0; border-bottom: 1px solid var(--border-subtle);">
                <div style="min-width: 130px; color: var(--text-primary); font-weight: 600;">${APP_LABELS[id]}</div>
                <div style="color: var(--text-secondary); line-height:1.5;">${APP_BLURBS[id] || ''}</div>
            </div>
        `).join('');

        body.innerHTML = `
            <div style="color: var(--accent-blue); font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 4px;">系统指南</div>
            <h2 style="margin: 0 0 20px 0; color: var(--text-primary); font-size: 20px;">OFFSET 操作指南</h2>

            ${this._section('窗口操作', `
                <div style="line-height:1.7; color: var(--text-secondary);">
                    拖动标题栏移动窗口，拖动边缘或角落调整大小。最小化后窗口进入任务栏；最大化后填满工作区，再点击可恢复；关闭按钮结束该应用会话。点击任意窗口将其置于前台。
                </div>
            `)}

            ${this._section('桌面与任务栏', `
                <div style="line-height:1.7; color: var(--text-secondary);">
                    每个已解锁应用均有桌面图标，双击（或根据设置单击）即可启动。图标可拖动到空闲网格；右键桌面可排序、排列、更换壁纸或外观。运行中和最小化的应用会显示在任务栏，点击可恢复窗口。
                </div>
            `)}

            ${this._section('通知与进度', `
                <div style="line-height:1.7; color: var(--text-secondary);">
                    新证据、应用解锁等事件会产生通知，点击任务栏铃铛可查看历史通知。档案保存已结案记录；完成全部案件后解锁战役档案。
                </div>
            `)}

            ${this._section('应用程序', appRows)}

            ${this._section('终端基础', `
                <div style="line-height:1.7; color: var(--text-secondary);">
                    终端是可交互的模拟命令行，而不仅是谜题界面。输入 <code style="background: rgba(255,255,255,0.06); padding: 2px 6px; border-radius: 3px;">help</code>
                    随时查看当前案件的可用命令。命令格式及文件名通常先出现在消息、案件资料或笔记中。终端用于处理已发现的线索，而不是盲目搜索。
                </div>
            `)}

            ${this._section('案件调查遇到困难？', `
                <div style="line-height:1.7; color: var(--text-secondary);">
                    切换至上方<strong style="color: var(--text-primary);">案件指南</strong>选项卡，查看当前目标、证据解锁状态及分级提示。如需完整解法，可打开完整教程。
                </div>
            `)}
        `;
    }
}
