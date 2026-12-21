# login.sh <username>  — đăng nhập D-CARE (5173) bằng mật khẩu test chung
c(){ node cdp.cjs "$@"; }
c eval "localStorage.clear(); sessionStorage.clear(); 1" >/dev/null
c nav http://localhost:5173/login 3500 >/dev/null
c click 'input[placeholder="vd: bs.nam"]' >/dev/null; c type "$1" >/dev/null
c click 'input[type=password]' >/dev/null; c type "${E2E_PASSWORD:?Can dat bien E2E_PASSWORD}" >/dev/null
c key Enter >/dev/null; sleep 4; c eval "location.href"; c text 300
