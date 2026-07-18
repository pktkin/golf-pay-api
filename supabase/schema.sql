-- Supabase SQL 에디터(대시보드 > SQL Editor)에서 실행할 것.
-- 정산결과(=history) 저장용 테이블. 참가자별 결과는 별도 테이블로 정규화했다.

create table if not exists settlements (
  id uuid primary key default gen_random_uuid(),
  final_amount integer not null,       -- 분배한 전체 팟머니(원)
  base_coin_per_game integer not null, -- 라운드 1개당 기본 지급 코인
  birdie_double boolean not null,
  double_par_penalty boolean not null,
  round_ids text[] not null,           -- 정산에 사용한 골프존 roundId 목록
  course_names text[] not null,        -- 정산에 사용한 라운드들의 코스명 (히스토리 화면 표시용)
  rounds jsonb not null default '[]'::jsonb, -- 정산에 실제 사용한 라운드 원본(홀별 파/스코어 포함). 상세조회(GET /history/:id) 전용
  created_at timestamptz not null default now()
);

create table if not exists settlement_results (
  id uuid primary key default gen_random_uuid(),
  settlement_id uuid not null references settlements(id) on delete cascade,
  user_id text not null,
  user_name text not null,
  golf_coins integer not null default 0,      -- rounds만으로 계산된 코인(기본코인 포함)
  holdem integer not null default 0,          -- 아래 4개는 골프 외 수동 조정(당구/홀덤/노래방/기타)
  karaoke integer not null default 0,
  billiards integer not null default 0,
  etc integer not null default 0,
  etc_memo text,
  coins integer not null,                     -- golf_coins + holdem+karaoke+billiards+etc (최종 코인)
  amount integer not null                     -- 백원 단위로 반올림된 금액. 양수: 받는 금액
);

create index if not exists settlement_results_settlement_id_idx on settlement_results(settlement_id);
create index if not exists settlement_results_user_id_idx on settlement_results(user_id);

-- 지금은 백엔드가 서비스 role key로만 접근하므로 RLS는 켜지 않았다.
-- 나중에 프론트엔드에서 Supabase 클라이언트로 직접 조회하게 하려면
-- RLS를 켜고 정책을 추가해야 한다.
