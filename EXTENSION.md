# GuessIt 확장 기능: 팀 스피드 퀴즈

이 디렉터리는 [GuessIt](https://github.com/RazvanGolan/GuessIt)을 확장한 버전입니다. 원본의 MIT 저작권 표시와 라이선스는 `LICENSE`에 보존되어 있습니다.

## 원본 코드 검토 및 재사용

| 원본 코드 | 확인한 내용 | 확장 내용 |
| --- | --- | --- |
| `MainPage`, `GameRoom`, `GameRound`, `GameSettings` | 개인전은 참가자, 설정, 현재 단어, 타이머, 점수, 그림을 Firestore의 `rooms/{id}` 문서 하나에 저장합니다. | 개인전은 그대로 유지하고 팀 스피드 퀴즈 경로를 별도로 추가했습니다. |
| `Whiteboard` | 캔버스의 획을 Firestore에서 다시 불러와 그리며, 여러 획을 묶어 업로드합니다. 업로드할 때마다 그림 전체를 다시 저장해 동시 수정 내용이 사라지고 방 문서가 계속 커졌습니다. | 캔버스 조작과 다시 그리기 기능을 재사용하고, 팀별 문서 경로, 원자적 추가, 포인터 입력을 적용했습니다. |
| `ChatBox` | 개인전의 추측은 채팅 메시지로 전송됩니다. 정답 판정과 점수 갱신은 클라이언트에서 처리합니다. | 개인전은 그대로 유지하고, 팀 답안은 호출 가능 함수를 통해 제출하여 팀별로 저장합니다. |
| `firebaseConfig`, `firestore.rules` | Firebase 설정은 환경 변수에서 가져오지만, `.firebaserc`에는 원본 프로젝트가 지정되어 있었습니다. 원본 규칙은 공개적인 방 쓰기를 허용했고 게스트 ID는 이름을 바탕으로 만들었습니다. | 프로젝트 별칭을 제거하고, 게스트 식별자로 Firebase 익명 인증 UID를 사용하며, 팀 상태·비밀 단어·점수에 대한 접근을 제한했습니다. |
| 라우터와 호스팅 | 브라우저 경로를 사용하려면 서버의 재작성 설정이 필요했습니다. | 해시 경로를 사용해 GitHub Pages의 저장소 하위 경로에서도 작동합니다. |

## 팀 데이터

- `teamRooms/{code}`: 호스트 UID, 참가자와 팀 배정, 조 이름(`teamNames`), 설정, 공통 상태, 전체 라운드 시간 정보, 팀 점수, 순위.
- `teamRooms/{code}/teams/team1..teamN`: 팀원, 현재 그림 담당자, 문제 번호, 패스 횟수, 점수, 최근 답안, 그림 동작 기록.
- `teamRooms/{code}/secrets/team1..teamN`: 정답과 문제 번호. 해당 팀의 현재 그림 담당자만 읽을 수 있고, Admin SDK 함수만 쓸 수 있습니다.

호스트가 모든 팀에 공통으로 적용되는 시작 시각에 90초 라운드를 시작합니다. 각 팀은 정답을 맞히거나 패스할 때마다 다음 문제로 넘어갑니다. 다음 그림 담당자는 해당 팀 안에서 순서대로 바뀝니다. 서버 트랜잭션은 참가자의 Firebase UID, 역할, 현재 라운드 종료 시각, 현재 정답을 확인합니다. Firestore 규칙은 현재 그림 담당자만 해당 팀의 그림 동작 기록을 수정할 수 있도록 합니다. 참가자는 방에 입장한 뒤 조와 정원 현황을 확인하고 원하는 조를 선택합니다. 서버 트랜잭션에서 조 정원을 다시 확인해 동시 입장으로 초과되지 않도록 합니다. 호스트는 대기실에서 플레이어를 다른 팀으로 배정하고 조 이름(1~12자)과 참가자 이름(1~30자)을 지정할 수 있습니다. 참가자도 대기실에서 본인 이름을 직접 바꿀 수 있습니다. 이름은 참가자 화면, 점수판, 최종 결과에 표시됩니다. 프로젝터 화면에는 정답 없이 점수만 표시됩니다.

기본값은 4팀(방 생성 시 2~8팀 선택 가능), 팀당 참가자 5명, 5라운드, 라운드당 90초, 한국어·영어 혼합 단어, 그림 담당자 자동 순환입니다. 정답 하나당 1점을 얻고 패스에는 점수가 없습니다. 호스트는 팀별 플레이어 정원에 포함되지 않습니다.

## 새 Firebase 프로젝트 및 배포

1. Firestore, Authentication(익명 및 이메일/비밀번호), Cloud Functions를 사용할 수 있는 새 Firebase 프로젝트를 만듭니다. Firebase 콘솔의 Firestore Database에서 `(default)` 데이터베이스를 **Standard/Native, 프로덕션 모드**로 생성합니다. Cloud Functions를 배포하려면 함수를 지원하는 프로젝트 요금제가 필요합니다.
2. `.env.example`을 `.env.local`로 복사하고 **새** 웹 앱의 설정값을 입력합니다. `.env.local`은 커밋하지 마세요.
3. 저장소 루트에서 `npm ci`를, `functions/`에서 `npm install`을 실행합니다.
4. `npx firebase login`을 실행한 다음 `npx firebase use --add`로 새 프로젝트를 로컬에서 선택합니다. `npx firebase deploy --only firestore:rules,functions`를 실행합니다. 이 체크아웃에는 원본 프로젝트 ID가 없습니다.
5. GitHub 저장소의 Settings → Variables and secrets → Actions → Variables에서 새 웹 앱의 `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`를 설정합니다. Pages 설정에서는 소스를 **GitHub Actions**로 선택합니다. `main`에 푸시하면 사이트가 빌드되고 배포됩니다.
6. GitHub Pages 도메인(`YOUR_USER.github.io` 또는 사용자 지정 도메인)을 Firebase Authentication의 승인된 도메인에 추가합니다.

로컬 개발: `npm start`; 단위 테스트: `node --test functions/gameLogic.test.js`; 프로덕션 빌드: `npm run build`. 원본 프로젝트 사용자를 위한 Firebase Hosting 설정은 남아 있지만, GitHub Pages는 프런트엔드만 호스팅합니다. Firebase 함수와 Firestore 규칙은 별도로 배포해야 합니다.

## 기존 개인전의 알려진 제한 사항

변경하지 않은 개인전은 여전히 공유 Firestore 문서에서 방 참가자에게 선택된 단어를 노출하고, 클라이언트가 점수를 직접 갱신할 수 있게 합니다. 이는 GuessIt에서 이어받은 동작입니다. 서버에서 검증하는 경쟁 게임에는 팀 스피드 퀴즈를 사용하세요. 개인전의 단어와 점수 처리를 함수로 옮기려면 라운드와 채팅 흐름을 이전해야 합니다.

현재 캔버스 동작 기록은 Firestore 규칙에 따라 최대 4,000개로 제한됩니다. 더 오래 그림을 그리는 세션이 필요하다면 이 제한을 늘리기 전에 획을 문제별 문서로 옮겨야 합니다.
