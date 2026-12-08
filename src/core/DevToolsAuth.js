const SESSION_KEY = 'offset_devtools_authed';
const CHECK_ENDPOINT = '/api/check-devtools-password';

export class DevToolsAuth {
        static isSessionAuthed() {
        try {
            return sessionStorage.getItem(SESSION_KEY) === '1';
        } catch {
            return false;
        }
    }

        static async promptAndVerify() {
        if (this.isSessionAuthed()) return true;

        const attempt = prompt('开发者工具密码：');
        if (attempt === null) return false; 

        try {
            const res = await fetch(CHECK_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: attempt }),
            });

            if (res.status === 429) {
                alert('尝试次数过多，请稍后再试。');
                return false;
            }

            const result = await res.json().catch(() => null);
            if (result && result.ok) {
                try { sessionStorage.setItem(SESSION_KEY, '1'); } catch {  }
                return true;
            }
            if (!res.ok) {
                alert('开发者工具暂不可用（服务器验证失败或尚未配置）。请参阅 DEVTOOLS_SETUP.md。');
                return false;
            }
            alert('密码错误。');
            return false;
        } catch (err) {
            alert('开发者工具暂不可用（无法连接服务器）。请参阅 DEVTOOLS_SETUP.md。');
            return false;
        }
    }
}
