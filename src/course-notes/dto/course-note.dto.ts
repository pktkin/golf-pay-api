import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class ListCourseNotesQueryDto {
  @IsOptional()
  @IsString()
  courseName?: string;
}

export class CreateCourseNoteDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: '코스명을 입력해야 합니다' })
  courseName!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1, { message: '메모 내용을 입력해야 합니다' })
  @MaxLength(500)
  note!: string;
}

export class UpdateCourseNoteDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: '메모 내용을 입력해야 합니다' })
  @MaxLength(500)
  note!: string;
}
