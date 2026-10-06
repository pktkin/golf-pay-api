import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { HttpError } from '../types/api';
import { CourseNotesRepository } from './course-notes.repository';
import { CreateCourseNoteDto, ListCourseNotesQueryDto, UpdateCourseNoteDto } from './dto/course-note.dto';

// 다음 게임 코스 고를 때 참고하려고 남기는 코스별 메모 (예: "OB 없어서 재미없음").
// 정산 저장(POST /history)할 때 같이 남길 수도 있고, 여기서 따로 추가/수정/삭제할 수도 있다.
@Controller('course-notes')
export class CourseNotesController {
  constructor(private readonly courseNotesRepository: CourseNotesRepository) {}

  @Get()
  async list(@Query() query: ListCourseNotesQueryDto) {
    return this.courseNotesRepository.findAll(query.courseName);
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateCourseNoteDto) {
    const [created] = await this.courseNotesRepository.createMany([{ courseName: dto.courseName, note: dto.note }]);
    return created;
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateCourseNoteDto) {
    const updated = await this.courseNotesRepository.update(id, dto.note);
    if (!updated) {
      throw new HttpError(404, `코스 메모를 찾을 수 없습니다 (id: ${id})`);
    }
    return updated;
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    const deleted = await this.courseNotesRepository.remove(id);
    if (!deleted) {
      throw new HttpError(404, `코스 메모를 찾을 수 없습니다 (id: ${id})`);
    }
    return { id, deleted: true };
  }
}
