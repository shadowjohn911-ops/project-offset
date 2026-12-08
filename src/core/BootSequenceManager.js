import { AudioController } from './AudioController.js';

export const DEFAULT_BOOT_LINES = [
    { text: 'OFFSET', highlight: true },
    { text: '调查操作系统' },
    { text: 'Build 1.0' },
    { text: '' },
    { text: '正在初始化内核……' },
    { text: '正在挂载加密卷……' },
    { text: '正在加载取证模块……' },
    { text: '正在同步调查数据库……' },
    { text: '正在验证调查员身份……' },
    { text: '就绪。', highlight: true },
];

// Pre-landing hardware self-test lines
export const PRE_LANDING_BOOT_LINES = [
    { text: 'OFFSET 终端系统', highlight: true },
    { text: '硬件自检' },
    { text: '' },
    { text: '正在启动……' },
    { text: '正在检查内存完整性……' },
    { text: '正在验证安全启动签名……' },
    { text: '正在加载系统界面……' },
    { text: '待命。', highlight: true },
];

// Case transition boot lines
export const CASE_TRANSITION_BOOT_LINES = [
    { text: 'OFFSET', highlight: true },
    { text: '案件已结案' },
    { text: '' },
    { text: '正在归档调查记录……' },
    { text: '正在清理当前工作区……' },
    { text: '正在加载下一项任务……' },
    { text: '正在同步案件数据……' },
    { text: '就绪。', highlight: true },
];

// Build case transition boot lines with case titles
export function buildCaseTransitionBootLines({ outgoingTitle, incomingTitle } = {}) {
    return [
        { text: 'OFFSET', highlight: true },
        { text: outgoingTitle ? `案件已结案: ${outgoingTitle}` : '案件已结案' },
        { text: '' },
        { text: '正在归档调查记录……' },
        { text: '正在清理当前工作区……' },
        { text: incomingTitle ? `正在加载任务： ${incomingTitle}...` : '正在加载下一项任务……' },
        { text: '正在同步案件数据……' },
        { text: '就绪。', highlight: true },
    ];
}

const GLITCH_CLASS = 'boot-glitch-pulse';

export class BootSequenceManager {
        constructor(container, options = {}) {
        this.container = container;
        this.opts = {
            lineDelay: 140,
            charDelay: 16,
            sound: true,
            glitchTarget: options.glitchTarget || container.closest('.fullscreen-layer') || container,
            ...options,
        };
        this._timeouts = [];
        this._glitchInterval = null;
        this._skipped = false;
        this._playing = false;
    }

        play(lines = DEFAULT_BOOT_LINES, onComplete) {
        this._clearTimers();
        this._skipped = false;
        this._playing = true;
        this._onComplete = onComplete;
        this.container.innerHTML = '';

        if (this.opts.sound) AudioController.bootHum();
        this._startGlitch();
        this._runLine(lines, 0);
    }

    /** Jump straight to completion — safe to call even if not playing. */
    skip() {
        if (!this._playing) return;
        this._skipped = true;
        this._clearTimers();
        this._finish();
    }

    _runLine(lines, i) {
        if (this._skipped) return;
        if (i >= lines.length) {
            this._finish();
            return;
        }

        const line = lines[i];
        const lineEl = document.createElement('p');
        lineEl.className = 'boot-line' + (line.highlight ? ' highlight' : '');
        this.container.appendChild(lineEl);

        if (!line.text) {
            const t = setTimeout(() => this._runLine(lines, i + 1), this.opts.lineDelay);
            this._timeouts.push(t);
            return;
        }

        this._typeText(lineEl, line.text, () => {
            if (line.highlight && this.opts.sound) AudioController.bootReady();
            const t = setTimeout(() => this._runLine(lines, i + 1), this.opts.lineDelay);
            this._timeouts.push(t);
        });
    }

    _typeText(el, text, done) {
        let idx = 0;
        const cursor = document.createElement('span');
        cursor.className = 'boot-caret';
        el.appendChild(document.createTextNode(''));
        el.appendChild(cursor);

        const tick = () => {
            if (this._skipped) return;
            idx += 1;
            el.firstChild.textContent = text.slice(0, idx);
            if (idx % 4 === 0 && this.opts.sound) AudioController.bootKey();
            if (idx < text.length) {
                const jitter = Math.random() * 14;
                const t = setTimeout(tick, this.opts.charDelay + jitter);
                this._timeouts.push(t);
            } else {
                cursor.remove();
                done();
            }
        };
        tick();
    }

        _startGlitch() {
        const target = this.opts.glitchTarget;
        const pulse = () => {
            if (this._skipped || !this._playing) return;
            target.classList.add(GLITCH_CLASS);
            setTimeout(() => target.classList.remove(GLITCH_CLASS), 90 + Math.random() * 120);
        };
        this._glitchInterval = setInterval(pulse, 900 + Math.random() * 1400);
    }

    _stopGlitch() {
        clearInterval(this._glitchInterval);
        this._glitchInterval = null;
        this.opts.glitchTarget.classList.remove(GLITCH_CLASS);
    }

    _clearTimers() {
        this._timeouts.forEach(clearTimeout);
        this._timeouts = [];
        if (this._glitchInterval) this._stopGlitch();
    }

    _finish() {
        this._playing = false;
        this._stopGlitch();
        if (this._onComplete) {
            const cb = this._onComplete;
            this._onComplete = null;
            cb();
        }
    }
}

export default BootSequenceManager;
