import { stateManager } from './StateManager.js';
import { AudioController } from './AudioController.js';
import { FirebaseSync } from './FirebaseSync.js';

const BRIEFING_PAGES = [
    { title: '欢迎，调查员', body: `<p>你已获得 <strong>OFFSET</strong> 机密数字调查系统的访问权限，可在安全工作站内处理、交叉核对并侦破案件。</p><p>所有调查工具都位于桌面，每个应用都是调查流程的一部分。</p>` },
    { title: '调查与证据', body: `<p>每项任务都有独立的<strong>案件档案</strong>，包含消息、媒体、证词和物证。</p><ul><li>按自己的节奏查阅各个应用中的资料。</li><li>将相关线索收藏到<strong>证据库</strong>，方便后续查阅。</li><li>注意交叉核对线索，早期发现可能在后续发挥作用。</li></ul>` },
    { title: '调查工具', body: `<p>初始工具包括：</p><ul><li><strong>案件资料</strong>：查阅官方档案及证据。</li><li><strong>消息</strong>：查看案件相关人员的通信。</li><li><strong>媒体查看器</strong>：检查照片等媒体证据。</li><li><strong>证据库</strong>：查看已收藏的证据。</li><li><strong>系统终端</strong>：执行诊断及解密命令；输入 <strong>help</strong> 查看帮助。</li></ul><p>嫌疑人、监控录像、时间线、调查地图、取证实验室、网络观察器、调查笔记和档案将随进度自动解锁。</p>` },
    { title: '提交案件报告', body: `<p>确认责任人及相关证据后，打开<strong>提交报告</strong>并提交结论。</p><p>正确提交将完成案件并解锁后续任务。错误提交不会扣分，你可以继续调查。</p>` },
    { title: '遇到困难时', body: `<p>可以利用现有工作区中的资料解决案件。遇到困难时，从桌面角落打开<strong>调查指南</strong>获取分级提示。</p><p>准备就绪，祝调查顺利。</p>` }
];

export class OnboardingManager {
    constructor() {
        this.registrationEl = document.getElementById('operator-registration');
        this.briefingEl = document.getElementById('mission-briefing');
        this.nameInput = document.getElementById('operator-name-input');
        this.nameError = document.getElementById('operator-name-error');
        this.continueBtn = document.getElementById('btn-operator-continue');

        this.pageTitleEl = document.getElementById('briefing-page-title');
        this.pageBodyEl = document.getElementById('briefing-page-body');
        this.dotsEl = document.getElementById('briefing-dots');
        this.prevBtn = document.getElementById('btn-briefing-prev');
        this.nextBtn = document.getElementById('btn-briefing-next');
        this.skipBtn = document.getElementById('btn-briefing-skip');

        this._pageIndex = 0;
    }

        showRegistration(onDone) {
        this.registrationEl.classList.remove('hidden');
        this.registrationEl.classList.add('fade-in');

        this.nameInput.value = stateManager.get('operator_name') || '';
        this.nameError.classList.add('hidden');
        this.nameInput.focus();

        const submit = () => {
            const name = this.nameInput.value.trim();
            if (!name) {
                this.nameError.classList.remove('hidden');
                this.nameInput.focus();
                return;
            }
            if (AudioController.click) AudioController.click();
            stateManager.set('operator_name', name);

            FirebaseSync.push('operators', { name, registeredAt: new Date().toISOString() });
            this._hide(this.registrationEl, onDone);
        };

        this.continueBtn.onclick = submit;
        this.nameInput.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
    }

        showBriefing(onDone) {
        this.briefingEl.classList.remove('hidden');
        this.briefingEl.classList.add('fade-in');
        this._pageIndex = 0;
        this._renderPage();

        this.prevBtn.onclick = () => {
            if (this._pageIndex === 0) return;
            if (AudioController.click) AudioController.click();
            this._pageIndex -= 1;
            this._renderPage();
        };
        this.nextBtn.onclick = () => {
            if (AudioController.click) AudioController.click();
            if (this._pageIndex >= BRIEFING_PAGES.length - 1) {
                this._hide(this.briefingEl, onDone);
                return;
            }
            this._pageIndex += 1;
            this._renderPage();
        };
        this.skipBtn.onclick = () => {
            if (AudioController.click) AudioController.click();
            this._hide(this.briefingEl, onDone);
        };
    }

    _renderPage() {
        const page = BRIEFING_PAGES[this._pageIndex];
        this.pageTitleEl.textContent = page.title;
        this.pageBodyEl.innerHTML = page.body;

        this.prevBtn.disabled = this._pageIndex === 0;
        if (this._pageIndex === 0) {
            this.prevBtn.classList.add('onboarding-secondary');
        } else {
            this.prevBtn.classList.remove('onboarding-secondary');
        }

        this.nextBtn.textContent = this._pageIndex === BRIEFING_PAGES.length - 1
            ? '开始调查' : '下一步';

        this.dotsEl.innerHTML = BRIEFING_PAGES
            .map((_, i) => `<span class="dot${i === this._pageIndex ? ' is-active' : ''}"></span>`)
            .join('');
    }

    _hide(el, onDone) {
        el.classList.add('fade-out');
        setTimeout(() => {
            el.classList.add('hidden');
            el.classList.remove('fade-out', 'fade-in');
            if (onDone) onDone();
        }, 700);
    }
}
