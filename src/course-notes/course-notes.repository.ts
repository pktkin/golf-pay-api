import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';
import { HttpError } from '../types/api';
import { CourseNote } from '../types/domain';

// HistoryRepository와 같은 방식 - 추상 클래스를 DI 토큰으로 사용한다.
export abstract class CourseNotesRepository {
  // courseName을 주면 그 코스 메모만, 안 주면 전체. 최신순.
  abstract findAll(courseName?: string): Promise<CourseNote[]>;
  abstract findBySettlementId(settlementId: string): Promise<CourseNote[]>;
  abstract createMany(
    inputs: { courseName: string; note: string; settlementId?: string }[]
  ): Promise<CourseNote[]>;
  abstract update(id: string, note: string): Promise<CourseNote | undefined>;
  // 삭제된 게 있으면 true, id에 해당하는 레코드가 원래 없었으면 false.
  abstract remove(id: string): Promise<boolean>;
  abstract removeBySettlementId(settlementId: string): Promise<void>;
}

interface CourseNoteRow {
  id: string;
  course_name: string;
  note: string;
  settlement_id: string | null;
  created_at: string;
  updated_at: string;
}

function toCourseNote(row: CourseNoteRow): CourseNote {
  return {
    id: row.id,
    courseName: row.course_name,
    note: row.note,
    settlementId: row.settlement_id ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// supabase/schema.sql의 course_notes 테이블을 사용한다.
@Injectable()
export class SupabaseCourseNotesRepository implements CourseNotesRepository {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async findAll(courseName?: string): Promise<CourseNote[]> {
    let query = this.supabase.from('course_notes').select('*').order('created_at', { ascending: false });
    if (courseName) {
      query = query.eq('course_name', courseName);
    }

    const { data, error } = await query;
    if (error) {
      throw new HttpError(502, `코스 메모 조회 실패: ${error.message}`);
    }

    return (data as CourseNoteRow[]).map(toCourseNote);
  }

  async findBySettlementId(settlementId: string): Promise<CourseNote[]> {
    const { data, error } = await this.supabase
      .from('course_notes')
      .select('*')
      .eq('settlement_id', settlementId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new HttpError(502, `코스 메모 조회 실패: ${error.message}`);
    }

    return (data as CourseNoteRow[]).map(toCourseNote);
  }

  async createMany(inputs: { courseName: string; note: string; settlementId?: string }[]): Promise<CourseNote[]> {
    if (inputs.length === 0) {
      return [];
    }

    const { data, error } = await this.supabase
      .from('course_notes')
      .insert(
        inputs.map((input) => ({
          course_name: input.courseName,
          note: input.note,
          settlement_id: input.settlementId ?? null,
        }))
      )
      .select();

    if (error) {
      throw new HttpError(502, `코스 메모 저장 실패: ${error.message}`);
    }

    return (data as CourseNoteRow[]).map(toCourseNote);
  }

  async update(id: string, note: string): Promise<CourseNote | undefined> {
    const { data, error } = await this.supabase
      .from('course_notes')
      .update({ note, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      throw new HttpError(502, `코스 메모 수정 실패: ${error.message}`);
    }

    return data ? toCourseNote(data as CourseNoteRow) : undefined;
  }

  async remove(id: string): Promise<boolean> {
    const { data, error } = await this.supabase.from('course_notes').delete().eq('id', id).select('id');

    if (error) {
      throw new HttpError(502, `코스 메모 삭제 실패: ${error.message}`);
    }

    return (data?.length ?? 0) > 0;
  }

  async removeBySettlementId(settlementId: string): Promise<void> {
    const { error } = await this.supabase.from('course_notes').delete().eq('settlement_id', settlementId);

    if (error) {
      throw new HttpError(502, `코스 메모 삭제 실패: ${error.message}`);
    }
  }
}
