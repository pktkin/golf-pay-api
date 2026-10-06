import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class GolfzonePlayerScoreDto {
  @IsString()
  @MinLength(1)
  userId!: string;

  @IsString()
  userName!: string;

  @IsArray()
  @IsNumber({}, { each: true })
  playScores!: number[];
}

export class GolfzoneRoundDto {
  @IsString()
  @MinLength(1)
  roundId!: string;

  @IsString()
  courseName!: string;

  @IsString()
  playedAt!: string;

  @IsArray()
  @IsNumber({}, { each: true })
  baseScores!: number[];

  @IsArray()
  @ArrayMinSize(2, { message: '라운드마다 참가자가 2명 이상 필요합니다' })
  @ValidateNested({ each: true })
  @Type(() => GolfzonePlayerScoreDto)
  players!: GolfzonePlayerScoreDto[];
}

// 골프 코인 계산 전용 (POST /calculate 미리보기). 홀덤/노래방/당구/기타는 단순 덧셈이라
// 프론트에서 이 응답의 coins에 바로 더해서 쓰면 되므로 여기서는 받지 않는다.
export class CalculateDto {
  @IsNumber()
  finalAmount!: number;

  @IsNumber()
  baseCoinPerGame!: number;

  @IsBoolean()
  birdieDouble!: boolean;

  @IsBoolean()
  doubleParPenalty!: boolean;

  @IsArray()
  @ArrayMinSize(1, { message: '정산할 라운드를 최소 1개 이상 선택해야 합니다' })
  @ValidateNested({ each: true })
  @Type(() => GolfzoneRoundDto)
  rounds!: GolfzoneRoundDto[];
}

// 골프 외 당구/홀덤/노래방/기타 수동 조정. 전부 0이면 그냥 안 보내도 됨(선택 필드).
export class PlayerAdjustmentDto {
  @IsString()
  @MinLength(1)
  userId!: string;

  @IsNumber()
  holdem!: number;

  @IsNumber()
  karaoke!: number;

  @IsNumber()
  billiards!: number;

  @IsNumber()
  etc!: number;

  @IsOptional()
  @IsString()
  etcMemo?: string;
}

// 정산 화면의 코스별 메모 입력창. 안 쓴 코스는 빈 문자열로 보내도 되고(서버에서 무시), 아예 빼도 된다.
export class SettlementCourseNoteDto {
  @IsString()
  @MinLength(1)
  courseName!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  note!: string;
}

// POST /history 저장 전용. CalculateDto와 같은 골프 계산 필드 + adjustments + courseNotes를 받는다.
export class SaveSettlementDto extends CalculateDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PlayerAdjustmentDto)
  adjustments?: PlayerAdjustmentDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SettlementCourseNoteDto)
  courseNotes?: SettlementCourseNoteDto[];
}
