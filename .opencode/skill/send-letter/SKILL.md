---
name: send-letter
description: 이 프로젝트에서 Resend로 편지(이메일)를 보내는 방식. 뉴스레터 웰컴 메일, 기존 구독자 일회성 발송, 임의 개인 발송 요청 시 사용. Buttondown은 구독 관리만 하고 실제 발송은 전부 Resend가 담당한다. "편지 보내줘", "메일 발송", "웰컴 이메일", "구독자에게 보내줘" 요청 시 즉시 사용.
version: 1.0.0
---

# 편지(이메일) 보내기 — Resend 방식

이 블로그의 이메일 발송 아키텍처. **Buttondown은 구독자 목록 관리만** 하고, 실제 메일 발송은 **전부 Resend**가 수행한다. Buttondown 자체 자동화(웰컴 시퀀스)는 쓰지 않는다($29/월 애드온이라 배제).

## 핵심 파일

| 파일 | 역할 |
|---|---|
| `lib/email-templates.mjs` | 이메일 템플릿 (순수 함수). `renderWelcomeEmail()` 웰컴, `renderBroadcastEmail()` 새 글 알림 |
| `lib/email.ts` | `sendWelcomeEmail(toEmail)`, `sendAdminNotification()`, `sendReplyNotification()` — Resend 클라이언트 래핑, 실패해도 throw 하지 않음(non-blocking) |
| `app/api/newsletter/route.ts` | 구독 API. Buttondown 등록 후 구독 확정(`type=regular`)인 경우에만 `sendWelcomeEmail(email)` 호출 |
| `app/api/unsubscribe/route.ts` | 수신거부 API. 서명 토큰 검증 후 Buttondown 구독자 조회·삭제(해지) |
| `lib/unsubscribe-token.mjs` | 수신거부 링크 서명 토큰(HMAC) 생성·검증. app과 스크립트가 공유 |
| `app/(ko)/(site)/unsubscribe/page.tsx` | 수신거부 페이지(`/unsubscribe`). 메일 링크의 `?email=&token=`으로 접속해야 해지 가능 |
| `scripts/send-welcome-existing.mjs` | 기존 활성 구독자(type=regular) 웰컴 메일 일회성 발송. `--dry-run` 지원 |
| `scripts/send-broadcast.mjs` | 새 글 알림 브로드캐스트. `--dry-run` / `--all` / `--limit N` 지원 |

## 환경 변수 (`.env.local`)

- `RESEND_API_KEY` — Resend API 키
- `EMAIL_FROM` — 발신 주소. 현재 `Duck Blog <news@duckblog.dev>`
- `BUTTONDOWN_API_KEY` — 구독자 목록 조회용 (발송에는 불필요). 수신거부 토큰 서명 secret으로도 쓰임
- `UNSUBSCRIBE_SECRET` — (선택) 수신거부 토큰 전용 secret. 설정하면 Vercel과 `.env.local` 양쪽에 같은 값을 넣어야 하고, 교체 시 기존 메일의 수신거부 링크가 무효가 됨
- `NEXT_PUBLIC_SITE_URL` — `https://duckblog.dev`

## 도메인 인증 상태

`duckblog.dev`는 Resend에서 **verified** (2026-12-15 완료). Cloudflare DNS에 4개 레코드 등록됨:

- TXT `resend._domainkey` (DKIM)
- MX `send` (우선순위 10, `feedback-smtp.us-east-1.amazonses.com`)
- TXT `send` (SPF: `v=spf1 include:amazonses.com ~all`)
- CNAME `rsend` → `send.forge.rmta.net` (DNS 전용, 프록시 꺼짐)

도메인 미인증 상태(테스트 모드)에서는 `onboarding@resend.dev` 발신으로 Resend 계정 소유자 이메일에만 발송되므로 주의.

## 발송 방법

### 1. 앱에서 (신규 구독자)

구독 API 성공 시 자동으로 웰컴 메일 발송. 별도 작업 없음.

### 2. 기존 구독자 일회성 발송

```bash
node scripts/send-welcome-existing.mjs --dry-run   # 대상자 확인만 (권장, 먼저 실행)
node scripts/send-welcome-existing.mjs             # 실제 발송
```

### 3. 임의 개인에게 편지 보내기 (스크립트 없이)

`renderWelcomeEmail` 템플릿을 재사용하거나 HTML을 직접 만들어 Resend API 호출:

```bash
node -e "
(async () => {
  const { config } = await import('dotenv');
  const env = config({ path: '.env.local' }).parsed;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: ['수신자@example.com'], subject: '제목', html: '<p>본문</p>' })
  });
  console.log(res.status, await res.text());
})();
"
```

웰컴 메일 템플릿을 그대로 쓸 경우 `lib/email-templates.mjs`의 `renderWelcomeEmail`과 `data/siteMetadata.js`(CJS)에서 인자를 채워 넣는다.

## 새 글 알림 브로드캐스트

새 글이 발행되면 전체 활성 구독자에게 알림을 보내는 방식. **수동 트리거** (게시 후 실행).

```bash
# 대상자·발송될 글 목록만 확인 (권장, 먼저 실행)
node scripts/send-broadcast.mjs --dry-run

# 실제 발송 (마지막 발송 이후의 새 글만)
node scripts/send-broadcast.mjs

# 최초 브로드캐스트: 기존 글 전체를 기준선으로 등록 + 최신 N개만 발송
node scripts/send-broadcast.mjs --all --limit 3
```

- **상태 파일**: `.snapshots/broadcast-state.json` (gitignore됨). 발송 이력 `sentSlugs`를 기록해 중복 발송을 방지.
- **최초 실행** (상태 파일 없음): 발송 없이 현재 발행 글들을 기준선으로 등록. 기존 글까지 보내려면 `--all`.
- **`--all`**: 상태와 무관하게 발행된 전체 글이 기준선 대상. `--limit N`과 조합하면 최신 N개만 발송하고 전체를 기준선으로 등록.
- **글 출처**: Firestore `posts` 컬렉션 (`status=published`). 스크립트가 firebase-admin으로 직접 조회.
- **본문**: `renderBroadcastEmail` — 글 제목(링크) + 요약 + 날짜. 하단에 `/unsubscribe` 수신거부 링크 포함.

## 수신거부

- 페이지: `/unsubscribe?email=...&token=...` (메일 하단 링크 전용) → `POST /api/unsubscribe`
- 토큰: 이메일 주소에 대한 HMAC 서명(`lib/unsubscribe-token.mjs`). 이메일만으로는 해지할 수 없어 제3자가 남의 구독을 끊을 수 없다.
- API: 토큰 검증 → Buttondown `GET /subscribers/{email}` 조회 → `DELETE /subscribers/{id}` 해지. 조회 404(이미 해지됨)는 성공, 그 외 Buttondown 실패는 502로 반환해 재시도를 유도한다.
- 웰컴·브로드캐스트 메일 하단에 수신자별 토큰 링크가 자동 포함됨.

## 발송 확인

```bash
curl -s https://api.resend.com/emails/<email_id> -H "Authorization: Bearer $RESEND_API_KEY"
```

`last_event`가 `delivered`면 성공. 도메인 상태 확인은 `GET https://api.resend.com/domains/<domain_id>`.

## 주의사항

1. **실제 발송 전 반드시 `--dry-run` 또는 대상자 목록 확인**을 먼저 한다.
2. Buttondown `type=regular` 필터는 **미확인(unactivated) 구독자를 제외**한다. 개인적으로 보내야 하는 대상이 목록에 없으면 `GET https://api.buttondown.email/v1/subscribers`로 전체 목록(type 무관)을 확인한다.
3. 네이버/다음 수신자는 도메인 인증(DKIM/SPF)이 없으면 스팸 처리될 수 있다 — 현재는 인증 완료되어 문제없음.
4. Buttondown 이중 opt-in이 켜져 있으면 신규 구독자는 `unactivated`로 생성되고, 구독 API는 웰컴 메일을 보내지 않는다(미확인 주소 발송 방지). 이 상태에서는 확인을 마쳐도 웰컴 메일이 가지 않으므로, 웰컴 메일을 쓰려면 Buttondown 대시보드에서 opt-in을 끄거나 확인 완료 webhook을 붙여야 한다.
5. 메일 본문은 한국어 단일 언어로 작성한다 (한자·중국어 혼용 금지).