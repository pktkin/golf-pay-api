import dotenv from 'dotenv';

dotenv.config();

export interface GolfzoneCredentials {
  golfzoneId: string;
  golfzonePassword: string;
}

// 그룹(가족) 멤버 계정을 GOLFZONE_ID_1/GOLFZONE_PW_1, GOLFZONE_ID_2/GOLFZONE_PW_2 ... 형태로 등록.
// 웹에서 아이디/비밀번호를 파라미터로 받지 않고 서버가 자체적으로 로그인하기 위함.
function loadGolfzoneAccounts(): GolfzoneCredentials[] {
  const accounts: GolfzoneCredentials[] = [];
  for (let i = 1; ; i++) {
    const golfzoneId = process.env[`GOLFZONE_ID_${i}`];
    const golfzonePassword = process.env[`GOLFZONE_PW_${i}`];
    if (!golfzoneId || !golfzonePassword) break;
    accounts.push({ golfzoneId, golfzonePassword });
  }
  return accounts;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  golfzone: {
    loginUrl: process.env.GOLFZONE_LOGIN_URL ?? 'https://www.golfzon.com/login',
    accounts: loadGolfzoneAccounts(),
  },
  supabase: {
    url: process.env.SUPABASE_URL ?? '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  },
};
