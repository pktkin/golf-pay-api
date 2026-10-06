import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CourseNotesRepository } from '../course-notes/course-notes.repository';
import { SaveSettlementDto } from '../settlement/dto/calculate.dto';
import { SettlementService } from '../settlement/settlement.service';
import { HttpError } from '../types/api';
import { HistoryRecordDetailWithNotes } from '../types/domain';
import { HistoryRepository } from './history.repository';

@Controller('history')
export class HistoryController {
  constructor(
    private readonly historyRepository: HistoryRepository,
    private readonly courseNotesRepository: CourseNotesRepository,
    private readonly settlementService: SettlementService
  ) {}

  // 목록은 가볍게 - 홀별 스코어(rounds)는 안 내려준다. 상세는 GET /history/:id.
  @Get()
  async list() {
    return this.historyRepository.findAll();
  }

  // 상세에는 그 정산 때 남긴 코스 메모(courseNotes)도 같이 내려준다.
  @Get(':id')
  async detail(@Param('id') id: string): Promise<HistoryRecordDetailWithNotes> {
    const record = await this.historyRepository.findById(id);
    if (!record) {
      throw new HttpError(404, `정산내역을 찾을 수 없습니다 (id: ${id})`);
    }
    const courseNotes = await this.courseNotesRepository.findBySettlementId(id);
    return { ...record, courseNotes };
  }

  // 정산을 지우면 그 정산 때 남긴 코스 메모도 같이 지운다(테스트/잘못 저장한 정산의 메모가 남지 않게).
  // /course-notes에서 정산 없이 따로 추가한 메모는 영향 없음.
  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.courseNotesRepository.removeBySettlementId(id);
    const deleted = await this.historyRepository.remove(id);
    if (!deleted) {
      throw new HttpError(404, `정산내역을 찾을 수 없습니다 (id: ${id})`);
    }
    return { id, deleted: true };
  }

  // 골프 계산은 서버에서 다시 하고(금액 위변조 방지), 홀덤/노래방/당구/기타 조정값은
  // 검증할 원본이 없는 수동 입력이라 그대로 받아서 저장한다.
  // rounds(홀별 스코어 원본)도 그대로 저장해서 나중에 상세조회(GET /history/:id)에서 볼 수 있게 한다.
  // courseNotes(코스별 메모)는 빈 칸은 버리고 나머지만 이 정산 id에 연결해서 저장한다.
  @Post()
  @HttpCode(201)
  async create(@Body() dto: SaveSettlementDto): Promise<HistoryRecordDetailWithNotes> {
    const results = this.settlementService.calculateSettlement(dto);

    const courseNames = new Set(dto.rounds.map((round) => round.courseName));
    const courseNotes = (dto.courseNotes ?? []).filter((courseNote) => courseNote.note.length > 0);
    for (const courseNote of courseNotes) {
      if (!courseNames.has(courseNote.courseName)) {
        throw new HttpError(400, `courseNotes의 courseName(${courseNote.courseName})이 rounds 코스 목록에 없습니다`);
      }
    }

    const record = await this.historyRepository.create({
      finalAmount: dto.finalAmount,
      baseCoinPerGame: dto.baseCoinPerGame,
      birdieDouble: dto.birdieDouble,
      doubleParPenalty: dto.doubleParPenalty,
      roundIds: dto.rounds.map((round) => round.roundId),
      courseNames: dto.rounds.map((round) => round.courseName),
      rounds: dto.rounds,
      results,
    });

    // 메모 저장이 실패하면 방금 만든 정산도 지운다 - 안 그러면 에러를 본 사용자가 다시 저장해서 정산이 중복된다.
    try {
      const savedCourseNotes = await this.courseNotesRepository.createMany(
        courseNotes.map((courseNote) => ({ ...courseNote, settlementId: record.id }))
      );
      return { ...record, courseNotes: savedCourseNotes };
    } catch (error) {
      await this.historyRepository.remove(record.id).catch(() => undefined);
      throw error;
    }
  }
}
