import { Controller, Get, Query } from '@nestjs/common';
import { env } from '../config/env';
import { HttpError } from '../types/api';
import { ListRoundsQueryDto } from './dto/list-rounds.dto';
import { GolfzoneService } from './golfzone.service';

@Controller('rounds')
export class RoundsController {
  constructor(private readonly golfzoneService: GolfzoneService) {}

  @Get()
  async list(@Query() query: ListRoundsQueryDto) {
    if (env.golfzone.accounts.length === 0) {
      throw new HttpError(500, '골프존 계정이 설정되지 않았습니다 (.env의 GOLFZONE_ID_1/GOLFZONE_PW_1 확인)');
    }

    return this.golfzoneService.fetchRoundsForGroup(env.golfzone.accounts, { page: query.page });
  }
}
