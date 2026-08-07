import { Injectable } from '@nestjs/common';
import puppeteer, { Browser, Page } from 'puppeteer';
import { env, GolfzoneCredentials } from '../config/env';
import { HttpError } from '../types/api';
import { GolfzoneRound } from '../types/domain';

// 2026-07-13 기준 실제 로그인 폼(member.golfzon.com/auth/login)을 로그인까지 해서 확인한 값.
const SELECTORS = {
  idInput: '#golfzon_login_id',
  passwordInput: '#golfzon_login_pwd',
  submitButton: 'button.btn_login',
};

// 골프존 화면(SPA)이 내부적으로 호출하는 JSON API. HTML 마크업보다 훨씬 안정적이라
// 이 API를 직접 호출한다.
//
// 이 API는 쿠키만으로는 인증되지 않는다. 로그인 후 발급되는 "at" 쿠키(JWT, httpOnly 아님)를
// 읽어서 x-golfzon-token: Bearer <at값> 헤더로 직접 실어 보내야 하고, apikey 헤더도 필요하다.
// (fetch에 credentials:'include'만 주면 CORS에서 막히고, 헤더 없이 페이지 직접 이동하면 403이 난다.)
// apikey는 골프존 자체 프론트엔드 번들에 박혀서 모든 브라우저에 그대로 노출되는 공개 클라이언트 키다
// (사용자 계정 비밀값이 아님 - 로그인 없이 아무나 개발자도구로 확인 가능).
const API_BASE = 'https://lobby.golfzon.com/v1/dotcom';
const GOLFZONE_WEB_API_KEY = 'c9IrBTgJG4zm5zkJ636xf23CL0defXAh';

// headless:true(새 헤드리스 모드)는 Windows에서 실제 Chrome 창이 잠깐 떴다 사라지는 현상이
// 있다 - 'shell'은 창을 그릴 코드 자체가 없는 chrome-headless-shell 바이너리를 써서 막는다.
// PUPPETEER_EXECUTABLE_PATH: Dockerfile에서 apt로 설치한 시스템 Chromium 경로를 넘겨준다.
// 로컬(비컨테이너) 실행 시에는 비어있으므로 Puppeteer 기본 동작(자체 다운로드본 사용)을 따른다.
// --no-sandbox: 컨테이너 안에서는 보통 root로 실행되는데, Chromium의 샌드박스가
// root에서의 구동을 막는다(권한 격리를 신뢰할 수 없어서) - 컨테이너 자체가 격리 단위이므로 끈다.
const LAUNCH_OPTIONS = {
  headless: 'shell' as const,
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
  args: process.env.PUPPETEER_EXECUTABLE_PATH ? ['--no-sandbox', '--disable-setuid-sandbox'] : [],
};

interface GolfzoneListItem {
  pgCode: number;
  pgYmd: string; // "2026.07.11"
  uiNameKr: string;
  prPlayerCnt: number;
}

interface GolfzoneHoleRow {
  rowType: 'P' | 'H' | 'S' | string;
  hn01: string;
  hn02: string;
  hn03: string;
  hn04: string;
  hn05: string;
  hn06: string;
  hn07: string;
  hn08: string;
  hn09: string;
  hn10: string;
  hn11: string;
  hn12: string;
  hn13: string;
  hn14: string;
  hn15: string;
  hn16: string;
  hn17: string;
  hn18: string;
}

interface GolfzoneFamilyScore extends GolfzoneHoleRow {
  prUiCode: number;
  userNickname: string;
}

interface GolfzoneStrokeDetail {
  strokeAndStableFord: {
    parHitScoreList: GolfzoneHoleRow[];
    familyScoreInfos: GolfzoneFamilyScore[];
  };
}

interface GolfzoneUserInfo {
  userNo: number;
  userNickname: string;
}

@Injectable()
export class GolfzoneService {
  // 18홀을 다 못 치고 중도에 끝난 라운드(우천 중단 등)는 안 친 홀의 hn** 값이 빈 문자열로
  // 내려온다. 그대로 Number()에 넣으면 NaN이 돼서 이후 DTO 검증(@IsNumber)에서 막힌다 -
  // 안 친 홀은 null로 남겨 두고 호출부에서 걸러낸다.
  private holeRowToArray(row: GolfzoneHoleRow): (number | null)[] {
    return [
      row.hn01, row.hn02, row.hn03, row.hn04, row.hn05, row.hn06,
      row.hn07, row.hn08, row.hn09, row.hn10, row.hn11, row.hn12,
      row.hn13, row.hn14, row.hn15, row.hn16, row.hn17, row.hn18,
    ].map((value) => {
      const num = Number(value);
      return value === '' || value == null || Number.isNaN(num) ? null : num;
    });
  }

  // 로그인(Puppeteer)만 브라우저가 필요하고, 토큰을 얻은 뒤의 API 호출은 브라우저 없이
  // Node에서 직접 해도 된다 - CORS는 브라우저가 강제하는 규칙이라 서버-서버 호출엔 적용되지 않는다.
  // 브라우저를 계속 띄워두고 page.evaluate(fetch)로 호출하는 것보다 훨씬 빠르고,
  // Promise.all로 병렬 호출도 자유롭게 할 수 있다.
  private async fetchJson<T>(url: string, accessToken: string): Promise<T> {
    const res = await fetch(url, {
      headers: {
        'x-golfzon-token': `Bearer ${accessToken}`,
        apikey: GOLFZONE_WEB_API_KEY,
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      throw new HttpError(502, `golfzone api request failed: ${res.status} ${url}`);
    }
    return res.json();
  }

  private async login(page: Page, credentials: GolfzoneCredentials): Promise<string> {
    // 로그인 페이지 최초 접속이 가끔(추정: Fly의 공유 아웃바운드 경로) 30초 타임아웃 나는 경우가
    // 있는데, 재시도하면 바로 풀리는 패턴이라 한 번만 재시도한다.
    try {
      await page.goto(env.golfzone.loginUrl, { waitUntil: 'domcontentloaded' });
    } catch {
      await page.goto(env.golfzone.loginUrl, { waitUntil: 'domcontentloaded' });
    }
    await page.waitForSelector(SELECTORS.idInput, { timeout: 15000 });
    await page.type(SELECTORS.idInput, credentials.golfzoneId);
    await page.type(SELECTORS.passwordInput, credentials.golfzonePassword);
    // 가끔 기본 30초로 부족한 경우가 있어 여유를 둔다.
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }),
      page.click(SELECTORS.submitButton),
    ]);

    if (page.url().includes('/auth/login')) {
      throw new HttpError(401, '골프존 로그인에 실패했습니다. 아이디/비밀번호를 확인하세요');
    }

    const cookies = await page.browserContext().cookies();
    const accessToken = cookies.find((cookie) => cookie.name === 'at')?.value;
    if (!accessToken) {
      throw new HttpError(502, '골프존 로그인은 됐지만 인증 토큰(at 쿠키)을 찾지 못했습니다');
    }

    return accessToken;
  }

  private toGolfzoneRound(
    item: GolfzoneListItem,
    detail: GolfzoneStrokeDetail,
    me: GolfzoneUserInfo
  ): GolfzoneRound {
    const { parHitScoreList, familyScoreInfos } = detail.strokeAndStableFord;

    const parRow = parHitScoreList.find((row) => row.rowType === 'P');
    const myScoreRow = parHitScoreList.find((row) => row.rowType === 'S');

    if (!parRow || !myScoreRow) {
      throw new HttpError(502, `골프존 응답 형식이 예상과 다릅니다 (roundId: ${item.pgCode})`);
    }

    const parRaw = this.holeRowToArray(parRow);
    const myRaw = this.holeRowToArray(myScoreRow);
    const familyRaw = familyScoreInfos.map((family) => ({
      userId: String(family.prUiCode),
      userName: family.userNickname,
      raw: this.holeRowToArray(family),
    }));

    // 18홀 중 일부만 친 라운드(우천 중단 등)는 안 친 홀이 null로 남는다 - 파와 참가자 전원의
    // 스코어가 모두 채워진 홀만 정산 대상으로 삼는다.
    const allRaws = [parRaw, myRaw, ...familyRaw.map((f) => f.raw)];
    const playedHoleIndexes = parRaw
      .map((_, hole) => hole)
      .filter((hole) => allRaws.every((raw) => raw[hole] !== null));
    const pick = (raw: (number | null)[]) => playedHoleIndexes.map((hole) => raw[hole] as number);

    return {
      roundId: String(item.pgCode),
      courseName: item.uiNameKr,
      playedAt: item.pgYmd.replace(/\./g, '-'),
      baseScores: pick(parRaw),
      players: [
        {
          userId: String(me.userNo),
          userName: me.userNickname,
          playScores: pick(myRaw),
        },
        ...familyRaw.map((family) => ({
          userId: family.userId,
          userName: family.userName,
          playScores: pick(family.raw),
        })),
      ],
    };
  }

  private async loginAndGetToken(browser: Browser, credentials: GolfzoneCredentials): Promise<string> {
    // page.close()가 가끔(원인 불명) 응답 없이 멈추는 경우가 있어서 여기서는 페이지를 따로
    // 닫지 않는다 - 어차피 doFetchRoundsForGroup이 끝나며 closeBrowserSafely로 브라우저
    // 전체를 정리(필요하면 강제 종료)하므로 개별 페이지를 닫지 않아도 누수되지 않는다.
    const page = await browser.newPage();
    return this.login(page, credentials);
  }

  // browser.close()도 드물게 멈추는 경우가 있어, 일정 시간 안에 끝나지 않으면
  // 프로세스를 강제 종료(SIGKILL)해서 좀비 크롬 프로세스가 쌓이는 것을 막는다.
  private async closeBrowserSafely(browser: Browser): Promise<void> {
    const CLOSE_TIMEOUT_MS = 5000;
    const closed = await Promise.race([
      browser.close().then(() => true).catch(() => false),
      new Promise<false>((resolve) => setTimeout(() => resolve(false), CLOSE_TIMEOUT_MS)),
    ]);

    if (!closed) {
      browser.process()?.kill('SIGKILL');
    }
  }

  // 로그인 내부 단계(goto/selector/navigation)마다 각자 타임아웃이 있지만, 재시도가
  // 겹치면 합이 몇 분까지 늘어날 수 있다 - 클라이언트가 그렇게 오래 기다려주지 않으므로
  // 전체 로그인 과정에 상한선을 하나 더 걸어서, 넘으면 바로 명확한 에러로 실패시킨다.
  private async withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new HttpError(504, message)), ms);
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        }
      );
    });
  }

  // at 토큰은 JWT라 서명 검증 없이도 만료시각(exp, epoch seconds)을 그대로 읽을 수 있다.
  private decodeJwtExpiryMs(token: string): number | null {
    try {
      const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
      return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
    } catch {
      return null;
    }
  }

  // Puppeteer 로그인(수 초~수십 초)이 매 요청의 병목이라, 계정별로 at 토큰을 만료 전까지
  // 캐싱해서 재사용한다. 캐시가 살아있으면 브라우저를 아예 띄우지 않고 골프존 API만 호출한다.
  private tokenCache = new Map<string, { accessToken: string; expiresAt: number }>();
  private readonly TOKEN_EXPIRY_BUFFER_MS = 30_000;
  private readonly TOKEN_FALLBACK_TTL_MS = 10 * 60 * 1000;

  private async getAccessToken(
    credentials: GolfzoneCredentials,
    getBrowser: () => Promise<Browser>
  ): Promise<string> {
    const cached = this.tokenCache.get(credentials.golfzoneId);
    if (cached && cached.expiresAt > Date.now() + this.TOKEN_EXPIRY_BUFFER_MS) {
      return cached.accessToken;
    }

    const browser = await getBrowser();
    const accessToken = await this.withTimeout(
      this.loginAndGetToken(browser, credentials),
      50_000,
      '골프존 로그인이 너무 오래 걸려 중단했습니다. 잠시 후 다시 시도해주세요'
    );
    const expiresAt = this.decodeJwtExpiryMs(accessToken) ?? Date.now() + this.TOKEN_FALLBACK_TTL_MS;
    this.tokenCache.set(credentials.golfzoneId, { accessToken, expiresAt });
    return accessToken;
  }

  private async fetchRoundsWithToken(
    accessToken: string,
    options: { page?: number } = {}
  ): Promise<GolfzoneRound[]> {
    const me = await this.fetchJson<GolfzoneUserInfo>(`${API_BASE}/user/status/info`, accessToken);
    const list = await this.fetchJson<GolfzoneListItem[]>(
      `${API_BASE}/scorecard/main/user/score/list?groupKey=0&orderKey=0&orderValue=0&page=${options.page ?? 1}`,
      accessToken
    );

    return Promise.all(
      list.map(async (item) => {
        const detail = await this.fetchJson<GolfzoneStrokeDetail>(
          `${API_BASE}/scorecard/score/${item.pgCode}/details/stroke`,
          accessToken
        );
        return this.toGolfzoneRound(item, detail, me);
      })
    );
  }

  // 요청마다 Chromium을 새로 띄우다 보니, 짧은 간격으로 중복 요청이 들어오면
  // (예: 버튼 두 번 클릭) 메모리 제한이 빡빡한 배포 환경에서 동시에 여러 개가
  // 뜨며 컨테이너가 죽을 수 있다. 같은 조건(options)의 요청이 이미 진행 중이면
  // 새로 띄우지 않고 그 결과를 같이 기다린다.
  private inFlightRequests = new Map<string, Promise<GolfzoneRound[]>>();

  // 골프존 나의기록실은 "로그인한 계정 본인이 참여한" 라운드만 보여준다.
  // 내기 그룹 멤버 중 계정 주인이 빠진 라운드는 그 계정 기록실엔 아예 나오지 않으므로,
  // 그룹 멤버 전원의 계정을 각각 크롤링해서 roundId 기준으로 합쳐야 그룹 전체 라운드가 모인다.
  // (그룹 멤버 중 아무도 크롤링 대상이 아닌 라운드는 원천적으로 알아낼 방법이 없다.)
  async fetchRoundsForGroup(
    accounts: GolfzoneCredentials[],
    options: { page?: number } = {}
  ): Promise<GolfzoneRound[]> {
    const key = JSON.stringify(options);
    const existing = this.inFlightRequests.get(key);
    if (existing) {
      return existing;
    }

    const request = this.doFetchRoundsForGroup(accounts, options).finally(() => {
      this.inFlightRequests.delete(key);
    });
    this.inFlightRequests.set(key, request);
    return request;
  }

  private async doFetchRoundsForGroup(
    accounts: GolfzoneCredentials[],
    options: { page?: number } = {}
  ): Promise<GolfzoneRound[]> {
    // 캐시된 토큰만으로 전부 처리되면 브라우저를 아예 띄울 필요가 없으므로, 실제로
    // 새 로그인이 필요해지는 시점에야 지연 생성한다.
    let browser: Browser | null = null;
    const getBrowser = async () => {
      if (!browser) {
        browser = await puppeteer.launch(LAUNCH_OPTIONS);
      }
      return browser;
    };

    try {
      const roundsByRoundId = new Map<string, GolfzoneRound>();

      for (const credentials of accounts) {
        const hadCachedToken = this.tokenCache.has(credentials.golfzoneId);
        const accessToken = await this.getAccessToken(credentials, getBrowser);

        let rounds: GolfzoneRound[];
        try {
          rounds = await this.fetchRoundsWithToken(accessToken, options);
        } catch (err) {
          // 방금 새로 로그인해서 얻은 토큰이면 재시도해도 소용없다 - 캐시돼있던
          // (만료/무효화됐을 수 있는) 토큰을 썼을 때만 새로 로그인해서 한 번 더 시도한다.
          if (!hadCachedToken) {
            throw err;
          }
          this.tokenCache.delete(credentials.golfzoneId);
          const freshToken = await this.getAccessToken(credentials, getBrowser);
          rounds = await this.fetchRoundsWithToken(freshToken, options);
        }

        for (const round of rounds) {
          roundsByRoundId.set(round.roundId, round);
        }
      }

      return Array.from(roundsByRoundId.values()).sort((a, b) => b.playedAt.localeCompare(a.playedAt));
    } finally {
      if (browser) {
        await this.closeBrowserSafely(browser);
      }
    }
  }
}
