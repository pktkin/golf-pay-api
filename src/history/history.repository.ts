import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';
import { HttpError } from '../types/api';
import { GolfzoneRound, HistoryRecord, HistoryRecordDetail } from '../types/domain';

// 추상 클래스를 DI 토큰으로 사용한다 (TS interface는 런타임에 사라져서 Nest DI 토큰으로 못 씀).
// 나중에 다른 저장소로 바꾸더라도 HistoryModule의 useClass만 바꾸면 된다.
export abstract class HistoryRepository {
  abstract findAll(): Promise<HistoryRecord[]>;
  // 통계용 - 버디/더블파 집계에 홀별 스코어(rounds)가 필요해서 전체를 상세로 가져온다.
  abstract findAllDetailed(): Promise<HistoryRecordDetail[]>;
  abstract findById(id: string): Promise<HistoryRecordDetail | undefined>;
  abstract create(input: Omit<HistoryRecordDetail, 'id' | 'createdAt'>): Promise<HistoryRecordDetail>;
  // 삭제된 게 있으면 true, id에 해당하는 레코드가 원래 없었으면 false.
  abstract remove(id: string): Promise<boolean>;
}

interface SettlementResultRow {
  user_id: string;
  user_name: string;
  golf_coins: number;
  holdem: number;
  karaoke: number;
  billiards: number;
  etc: number;
  etc_memo: string | null;
  coins: number;
  amount: number;
}

interface SettlementRow {
  id: string;
  final_amount: number;
  base_coin_per_game: number;
  birdie_double: boolean;
  double_par_penalty: boolean;
  round_ids: string[];
  course_names: string[];
  created_at: string;
  settlement_results: SettlementResultRow[];
}

// 목록(findAll)은 이 컬럼만 select해서 무거운 rounds(홀별 스코어)를 안 내려받는다.
const SUMMARY_COLUMNS = 'id, final_amount, base_coin_per_game, birdie_double, double_par_penalty, round_ids, course_names, created_at, settlement_results(*)';
// 상세(findById)는 rounds까지 전부 내려받는다.
const DETAIL_COLUMNS = '*, settlement_results(*)';

function toHistoryRecord(row: SettlementRow): HistoryRecord {
  return {
    id: row.id,
    finalAmount: row.final_amount,
    baseCoinPerGame: row.base_coin_per_game,
    birdieDouble: row.birdie_double,
    doubleParPenalty: row.double_par_penalty,
    roundIds: row.round_ids,
    courseNames: row.course_names,
    createdAt: row.created_at,
    results: row.settlement_results.map((result) => ({
      userId: result.user_id,
      userName: result.user_name,
      golfCoins: result.golf_coins,
      holdem: result.holdem,
      karaoke: result.karaoke,
      billiards: result.billiards,
      etc: result.etc,
      etcMemo: result.etc_memo ?? undefined,
      coins: result.coins,
      amount: result.amount,
    })),
  };
}

function toHistoryRecordDetail(row: SettlementRow & { rounds: GolfzoneRound[] }): HistoryRecordDetail {
  return {
    ...toHistoryRecord(row),
    rounds: row.rounds,
  };
}

// supabase/schema.sql의 settlements + settlement_results 테이블을 사용한다.
@Injectable()
export class SupabaseHistoryRepository implements HistoryRepository {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<HistoryRecord[]> {
    const { data, error } = await this.supabase
      .from('settlements')
      .select(SUMMARY_COLUMNS)
      .order('created_at', { ascending: false });

    if (error) {
      throw new HttpError(502, `정산내역 조회 실패: ${error.message}`);
    }

    return (data as unknown as SettlementRow[]).map(toHistoryRecord);
  }

  async findAllDetailed(): Promise<HistoryRecordDetail[]> {
    const { data, error } = await this.supabase
      .from('settlements')
      .select(DETAIL_COLUMNS)
      .order('created_at', { ascending: true });

    if (error) {
      throw new HttpError(502, `정산내역 조회 실패: ${error.message}`);
    }

    return (data as unknown as (SettlementRow & { rounds: GolfzoneRound[] })[]).map(toHistoryRecordDetail);
  }

  async findById(id: string): Promise<HistoryRecordDetail | undefined> {
    const { data, error } = await this.supabase
      .from('settlements')
      .select(DETAIL_COLUMNS)
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw new HttpError(502, `정산내역 조회 실패: ${error.message}`);
    }

    return data ? toHistoryRecordDetail(data as unknown as SettlementRow & { rounds: GolfzoneRound[] }) : undefined;
  }

  async create(input: Omit<HistoryRecordDetail, 'id' | 'createdAt'>): Promise<HistoryRecordDetail> {
    const { data: settlement, error: settlementError } = await this.supabase
      .from('settlements')
      .insert({
        final_amount: input.finalAmount,
        base_coin_per_game: input.baseCoinPerGame,
        birdie_double: input.birdieDouble,
        double_par_penalty: input.doubleParPenalty,
        round_ids: input.roundIds,
        course_names: input.courseNames,
        rounds: input.rounds,
      })
      .select()
      .single();

    if (settlementError || !settlement) {
      throw new HttpError(502, `정산내역 저장 실패: ${settlementError?.message}`);
    }

    const { data: results, error: resultsError } = await this.supabase
      .from('settlement_results')
      .insert(
        input.results.map((result) => ({
          settlement_id: settlement.id,
          user_id: result.userId,
          user_name: result.userName,
          golf_coins: result.golfCoins,
          holdem: result.holdem,
          karaoke: result.karaoke,
          billiards: result.billiards,
          etc: result.etc,
          etc_memo: result.etcMemo ?? null,
          coins: result.coins,
          amount: result.amount,
        }))
      )
      .select();

    if (resultsError) {
      throw new HttpError(502, `정산결과 저장 실패: ${resultsError.message}`);
    }

    return toHistoryRecordDetail({
      ...settlement,
      settlement_results: results ?? [],
    } as SettlementRow & { rounds: GolfzoneRound[] });
  }

  async remove(id: string): Promise<boolean> {
    const { data, error } = await this.supabase.from('settlements').delete().eq('id', id).select('id');

    if (error) {
      throw new HttpError(502, `정산내역 삭제 실패: ${error.message}`);
    }

    return (data?.length ?? 0) > 0;
  }
}
