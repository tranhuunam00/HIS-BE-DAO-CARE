// Vite dev cho FE D-SONO khi test local: cổng 6002, /api -> backend D-SONO 6001
// (vite.config.ts gốc trỏ 5000 = cổng backend D-CARE trên máy này). Không sửa repo.
import { createRequire } from 'module';
const require = createRequire('D:/DSONO/frontend/package.json');
const react = require('@vitejs/plugin-react').default;

export default {
  root: 'D:/DSONO/frontend',
  plugins: [react()],
  server: {
    port: 6002,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:6001', changeOrigin: true } },
  },
};
