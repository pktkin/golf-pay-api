import { Module } from '@nestjs/common';
import { CourseNotesController } from './course-notes.controller';
import { CourseNotesRepository, SupabaseCourseNotesRepository } from './course-notes.repository';

@Module({
  controllers: [CourseNotesController],
  providers: [{ provide: CourseNotesRepository, useClass: SupabaseCourseNotesRepository }],
  exports: [CourseNotesRepository],
})
export class CourseNotesModule {}
