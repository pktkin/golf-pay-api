import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';

export class ListRoundsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number;
}