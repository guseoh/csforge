/** Owner-only actions a guest can reach from public pages. The login dialog names the one that was requested. */
export type LoginAction = 'QUIZ' | 'PROGRESS' | 'NOTE' | 'WRONG_NOTE' | 'REVIEW' | 'BOOKMARK' | 'IMPORT'

const LOGIN_ACTION_TITLES: Record<LoginAction, string> = {
  QUIZ: '문제 풀기는 로그인 후 이용할 수 있습니다',
  PROGRESS: '학습 기록은 로그인 후 남길 수 있습니다',
  NOTE: '개인 노트는 로그인 후 쓸 수 있습니다',
  WRONG_NOTE: '오답 노트는 로그인 후 볼 수 있습니다',
  REVIEW: '복습 일정은 로그인 후 볼 수 있습니다',
  BOOKMARK: '북마크는 로그인 후 쓸 수 있습니다',
  IMPORT: '콘텐츠 가져오기는 로그인 후 이용할 수 있습니다',
}

export function loginActionTitle(action: LoginAction | undefined) {
  return action ? LOGIN_ACTION_TITLES[action] : '내 학습 공간에 로그인'
}

/** Infers the requested action from an owner-only path such as `/quiz/41` or `/wrong-notes`. */
export function loginActionForPath(pathname: string): LoginAction | undefined {
  if (pathname.startsWith('/quiz')) return 'QUIZ'
  if (pathname.startsWith('/wrong-notes')) return 'WRONG_NOTE'
  if (pathname.startsWith('/review')) return 'REVIEW'
  if (pathname.startsWith('/bookmarks')) return 'BOOKMARK'
  if (pathname.startsWith('/settings/import')) return 'IMPORT'
  if (pathname.includes('/focus')) return 'PROGRESS'
  return undefined
}
