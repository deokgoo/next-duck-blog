/**
 * email-templates.mjs
 *
 * 웰컴 이메일 한국어 템플릿 (순수 함수, 외부 의존성 없음)
 * - app 코드: lib/email.ts 에서 import
 * - 일회성 스크립트: scripts/send-welcome-existing.mjs 에서 import
 */

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Apple SD Gothic Neo', 'Noto Sans KR', Roboto, sans-serif";

/**
 * 웰컴 이메일의 제목과 HTML 본문을 생성한다.
 * @param {object} params
 * @param {string} params.siteUrl - 블로그 기본 URL (예: https://duckblog.dev)
 * @param {string} params.siteTitle - 블로그 제목 (예: Duck Blog)
 * @param {string} params.description - 블로그 소개 문구
 * @param {string} params.contactEmail - 문의 연락처 이메일
 * @param {string} [params.unsubscribeUrl] - 서명 토큰이 담긴 수신 거부 URL (선택)
 * @returns {{ subject: string, html: string }}
 */
export function renderWelcomeEmail({ siteUrl, siteTitle, description, contactEmail, unsubscribeUrl }) {
  const subject = `[${siteTitle}] 뉴스레터 구독이 완료되었습니다`;

  const unsubscribeLine = unsubscribeUrl
    ? `더 이상 소식을 받고 싶지 않다면 <a href="${unsubscribeUrl}" style="color: #6b7280; text-decoration: underline;">수신 거부</a>를 클릭해 주세요.`
    : `수신 거부가 필요하시면 <a href="mailto:${contactEmail}" style="color: #6b7280;">${contactEmail}</a>로 회신해 주세요.`;

  const html = `
    <div style="font-family: ${FONT_STACK}; max-width: 600px; margin: 0 auto; color: #1a1a1a;">
      <h2 style="border-bottom: 2px solid #e5e7eb; padding-bottom: 12px; margin-bottom: 20px;">
        ${siteTitle} 뉴스레터에 오신 것을 환영합니다
      </h2>

      <p style="line-height: 1.7; margin: 0 0 16px 0;">
        안녕하세요. 뉴스레터를 구독해주셔서 감사합니다.
      </p>

      <p style="line-height: 1.7; margin: 0 0 16px 0;">
        ${description}
      </p>

      <p style="line-height: 1.7; margin: 0 0 24px 0;">
        앞으로 새로운 글이 올라오면 이메일로 소식을 전해드립니다.
        이미 발행된 글은 아래 아카이브에서 바로 확인하실 수 있습니다.
      </p>

      <a href="${siteUrl}" style="display: inline-block; padding: 12px 24px; background-color: #2563eb; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: bold;">
        블로그 아카이브 둘러보기
      </a>

      <p style="color: #9ca3af; font-size: 12px; line-height: 1.6; margin-top: 32px; border-top: 1px solid #e5e7eb; padding-top: 16px;">
        본 메일은 ${siteTitle} 뉴스레터 구독 승인 시 자동으로 발송되었습니다.<br />
        ${unsubscribeLine}
      </p>
    </div>
  `.trim();

  return { subject, html };
}

/**
 * 새 글 알림(브로드캐스트) 이메일의 제목과 HTML 본문을 생성한다.
 * @param {object} params
 * @param {Array<{title: string, summary?: string, slug: string, category?: string, date?: string}>} params.posts - 발송할 새 글 목록
 * @param {string} params.siteUrl - 블로그 기본 URL (예: https://duckblog.dev)
 * @param {string} params.siteTitle - 블로그 제목 (예: Duck Blog)
 * @param {string} params.unsubscribeUrl - 수신 거부 페이지 URL
 * @param {string} [params.intro] - 본문 상단에 넣을 따뜻한 인사말 (선택)
 * @returns {{ subject: string, html: string }}
 */
export function renderBroadcastEmail({ posts, siteUrl, siteTitle, unsubscribeUrl, intro }) {
  const count = posts.length;
  const subject =
    count > 1
      ? `[${siteTitle}] 새로운 글 ${count}개가 도착했습니다`
      : `[${siteTitle}] 새로운 글이 도착했습니다`;

  const postItems = posts
    .map((post) => {
      const url = `${siteUrl}/blog/${post.category || 'dev'}/${post.slug}`;
      const dateStr = post.date ? String(post.date).slice(0, 10) : '';
      return `
      <div style="background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 22px 24px; margin: 0 0 16px 0;">
        <a href="${url}" style="color: #2563eb; font-size: 18px; font-weight: bold; text-decoration: underline; line-height: 1.4;">
          ${post.title}
        </a>
        ${dateStr ? `<div style="color: #9ca3af; font-size: 12px; margin-top: 6px;">${dateStr}</div>` : ''}
        ${post.summary ? `<p style="color: #4b5563; line-height: 1.7; margin: 10px 0 0 0; font-size: 14px;">${post.summary}</p>` : ''}
        <a href="${url}" style="display: inline-block; margin-top: 14px; color: #2563eb; font-size: 14px; font-weight: bold; text-decoration: none;">
          읽으러가기 →
        </a>
      </div>`;
    })
    .join('');

  const introHtml = intro
    ? `<p style="line-height: 1.8; margin: 0 0 20px 0; color: #374151;">${intro}</p>`
    : '';

  const html = `
    <div style="background-color: #eef2ff; background-image: linear-gradient(160deg, #e0e7ff 0%, #f0f9ff 50%, #ecfeff 100%); padding: 40px 16px;">
      <div style="max-width: 600px; margin: 0 auto; font-family: ${FONT_STACK}; color: #1a1a1a;">
        <div style="text-align: center; margin-bottom: 6px; font-size: 34px; line-height: 1;">🦆</div>
        <h2 style="text-align: center; margin: 10px 0 6px 0; font-size: 24px;">
          새로운 글이 도착했습니다
        </h2>
        <p style="text-align: center; color: #6b7280; font-size: 13px; margin: 0 0 26px 0;">
          ${siteTitle} 뉴스레터
        </p>

        ${introHtml}

        <p style="line-height: 1.7; margin: 0 0 24px 0;">
          ${siteTitle}에 새로운 글이 올라왔습니다. 아래에서 확인해 주세요.
        </p>

        ${postItems}

        <p style="color: #9ca3af; font-size: 12px; line-height: 1.6; margin-top: 32px; border-top: 1px solid #d1d5db; padding-top: 16px;">
          더 이상 소식을 받고 싶지 않다면 <a href="${unsubscribeUrl}" style="color: #6b7280; text-decoration: underline;">수신 거부</a>를 클릭해 주세요.<br />
          본 메일은 ${siteTitle} 뉴스레터 구독자에게 발송되었습니다.
        </p>
      </div>
    </div>
  `.trim();

  return { subject, html };
}