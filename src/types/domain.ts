// 골프존 "나의기록실" 상세분석(경기결과 상세분석 > 동반자 스코어)에서 가져오는 라운드 기록.
// 로그인 계정 본인 + 같은 배틀존 라운드를 함께 친 동반자까지 한 번에 포함된다.
export interface GolfzonePlayerScore {
  userId: string;
  userName: string;
  // 18홀 각각의 "기준타수(Par) 대비 스코어" (버디 -1, 파 0, 보기 +1 ...)
  playScores: number[];
}

export interface GolfzoneRound {
  roundId: string;
  courseName: string;
  playedAt: string; // YYYY-MM-DD
  baseScores: number[]; // 18홀 각각의 기준타수(Par)
  players: GolfzonePlayerScore[];
}

// 골프 라운드로 계산되는 코인 외에, 그날 같이한 당구/홀덤/노래방 등의 결과를 수동으로 더하는 값.
// 참가자별로 하나씩, golf-gazza(https://golf-gazza.vercel.app/tadang/new)의 "추가 페널티" 섹션과 동일한 항목.
export interface PlayerAdjustment {
  userId: string;
  holdem: number;
  karaoke: number;
  billiards: number;
  etc: number;
  etcMemo?: string;
}

// 골프 코인 계산 전용 요청 (POST /calculate 미리보기). 홀덤/노래방/당구/기타 조정은
// 단순 덧셈이라 프론트에서 이 결과의 coins에 바로 더해서 쓰면 되고, API로 넘길 필요가 없다.
export interface CalculateRequest {
  finalAmount: number; // 분배할 전체 팟머니(원) - 코인 비중만큼 나눠 받는다
  baseCoinPerGame: number; // 라운드 1개당 기본 지급 코인 (참가만 해도 받는 코인)
  birdieDouble: boolean; // 홀에서 누구든 버디 이하가 나오면 그 홀은 참가자 전원 스코어 x2
  doubleParPenalty: boolean; // 더블파(기준타수 x2) 나온 홀은 그 사람 스코어 x2
  rounds: GolfzoneRound[]; // 정산 대상으로 선택한 라운드 (여러 개 가능)
}

export interface GolfCoinsResult {
  userId: string;
  userName: string;
  coins: number; // 골프 라운드로만 계산된 코인
  amount: number; // finalAmount * (coins / 전체 코인 합), 백원 단위 반올림
}

// 저장 요청(POST /history)은 골프 계산에 필요한 값 + 골프 외 수동 조정까지 받는다.
export interface SaveSettlementRequest extends CalculateRequest {
  adjustments?: PlayerAdjustment[]; // 선택. rounds에 없는 userId가 있으면 에러
  courseNotes?: { courseName: string; note: string }[]; // 선택. rounds에 없는 courseName이 있으면 에러, 빈 note는 무시
}

// 다음 게임 코스 고를 때 참고하는 코스별 메모 (예: "OB 없어서 재미없음"). course_notes 테이블.
export interface CourseNote {
  id: string;
  courseName: string;
  note: string;
  settlementId?: string; // 정산 저장 때 같이 남긴 메모면 그 정산 id. 정산을 삭제하면 메모도 같이 삭제된다
  createdAt: string;
  updatedAt: string;
}

export interface SettlementResult {
  userId: string;
  userName: string;
  golfCoins: number; // rounds만으로 계산된 코인 (기본코인 포함)
  holdem: number;
  karaoke: number;
  billiards: number;
  etc: number;
  etcMemo?: string;
  coins: number; // golfCoins + holdem+karaoke+billiards+etc (최종 코인)
  amount: number; // finalAmount * (coins / 전체 코인 합), 백원 단위 반올림
}

// 계산 후 Supabase에 저장되는 정산내역 (history/history.repository.ts 참고)
// GET /history(목록)에서 쓰는 요약 형태 - 홀별 스코어(rounds)는 무거워서 뺐다.
export interface HistoryRecord {
  id: string;
  finalAmount: number;
  baseCoinPerGame: number;
  birdieDouble: boolean;
  doubleParPenalty: boolean;
  roundIds: string[];
  courseNames: string[]; // 히스토리 화면에 코스명을 보여주기 위해 별도로 저장
  results: SettlementResult[];
  createdAt: string;
}

// GET /history/:id(상세)에서만 내려주는 형태 - 정산에 실제 사용한 라운드 원본(홀별 파/스코어) 포함.
export interface HistoryRecordDetail extends HistoryRecord {
  rounds: GolfzoneRound[];
}

// GET /history/:id, POST /history 응답 - 그 정산 때 남긴 코스 메모까지 포함.
export interface HistoryRecordDetailWithNotes extends HistoryRecordDetail {
  courseNotes: CourseNote[];
}

export interface StatisticsSummary {
  totalRounds: number;
  totalAmountSettled: number;
  byPlayer: {
    userId: string;
    userName: string;
    netAmount: number;
    roundCount: number;
    holdemTotal: number;
    karaokeTotal: number;
    billiardsTotal: number;
    etcTotal: number;
    birdieOrBetterCount: number; // 본인이 직접 버디 이하를 기록한 홀 수
    doubleParCount: number; // 본인이 더블파 이상을 기록한 홀 수
  }[];
  topWinner: { userId: string; userName: string; netAmount: number } | null;
  topLoser: { userId: string; userName: string; netAmount: number } | null;
  // 최근 라운딩 날짜(내림차순) → 코스명 순으로 정렬해서 내려준다.
  topCourses: {
    courseName: string;
    count: number;
    lastPlayedAt: string | null; // YYYY-MM-DD. 홀별 스코어(rounds) 없이 저장된 옛 정산뿐이면 null
  }[];
  timeline: {
    id: string;
    createdAt: string;
    results: { userId: string; userName: string; amount: number }[];
  }[];
}
