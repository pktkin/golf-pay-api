import { Global, Module } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env';

export const SUPABASE_CLIENT = Symbol('SUPABASE_CLIENT');

// 백엔드 전용 - service role key를 쓰므로 RLS를 우회한다. 프론트엔드에는 절대 노출하면 안 된다.
//
// SUPABASE_URL/KEY가 아직 설정 안 됐어도(Supabase 프로젝트 만들기 전) 서버 부팅 자체는
// 되게 해서 health/rounds 같은 다른 엔드포인트는 계속 쓸 수 있게 한다.
// history/calculate/statistics처럼 실제로 DB를 쓰는 요청만 그 시점에 에러가 난다.
@Global()
@Module({
  providers: [
    {
      provide: SUPABASE_CLIENT,
      useFactory: () => {
        if (!env.supabase.url || !env.supabase.serviceRoleKey) {
          console.warn(
            'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY가 설정되지 않았습니다. ' +
              'history/calculate/statistics 요청은 실패합니다. .env를 확인하세요.'
          );
          return createClient('https://placeholder.supabase.co', 'placeholder-key');
        }
        return createClient(env.supabase.url, env.supabase.serviceRoleKey);
      },
    },
  ],
  exports: [SUPABASE_CLIENT],
})
export class SupabaseModule {}
