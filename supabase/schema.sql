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

-- 다음 게임 코스 고를 때 참고하는 코스별 메모 (예: "OB 없어서 재미없음").
-- 코스 하나에 메모가 여러 개 쌓일 수 있다. 정산 저장 때 같이 남긴 메모는 settlement_id로 연결되고,
-- 정산을 삭제하면 그 정산의 메모도 API(DELETE /history/:id)에서 같이 지운다. on delete set null은 대시보드에서
-- 정산을 직접 지웠을 때 메모가 남는 것뿐이라 그대로 둔다(스키마 변경 없이 적용하려고).
create table if not exists course_notes (
  id uuid primary key default gen_random_uuid(),
  course_name text not null,
  note text not null,
  settlement_id uuid references settlements(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists course_notes_course_name_idx on course_notes(course_name);
create index if not exists course_notes_settlement_id_idx on course_notes(settlement_id);

-- 지금은 백엔드가 서비스 role key로만 접근하므로 RLS는 켜지 않았다.
-- 나중에 프론트엔드에서 Supabase 클라이언트로 직접 조회하게 하려면
-- RLS를 켜고 정책을 추가해야 한다.
