# GuessIt

이 포크는 원본 개인전과 MIT 라이선스를 유지하면서 **팀 스피드 퀴즈**를 추가합니다. 원본 코드 분석, Firebase 데이터 모델, 설정 방법, GitHub Pages 배포 방법은 [EXTENSION.md](EXTENSION.md)를 참고하세요.

두 모드의 현재 실제 진행 규칙과 제한 사항은 [GAME_RULES.md](GAME_RULES.md)를 참고하세요.

아래는 원본 개인전에 대한 설명입니다. 팀전 설정 방법은 [EXTENSION.md](EXTENSION.md)에 있습니다.

GuessIt은 React로 만든 대화형 멀티플레이어 단어 맞히기 게임입니다. 인증, 호스팅, 데이터베이스 관리에는 Firebase를 사용합니다. 플레이어는 로그인해서 게임에 참가하거나 게임을 열고, 다른 플레이어의 그림을 보고 정답 단어를 맞히며 경쟁할 수 있습니다.

## 기능

### 인증
- 이메일과 비밀번호로 로그인할 수 있습니다.
- 게스트로도 플레이할 수 있습니다.

### 게임 관리
- **게임 참가/개설:** 새 게임에 참가하거나 게임을 열 수 있습니다.
- **플레이어 초대:** 초대 링크나 QR 코드를 공유해 친구를 초대할 수 있습니다.

### 소통
- 게임 내 채팅으로 다른 플레이어와 대화하고 답을 제출할 수 있습니다.

### 게임 진행
- 모든 플레이어가 한 번씩 그림을 그리면 해당 라운드가 끝납니다.
- 그림 담당자는 무작위로 제시된 단어 세 개 중 하나를 골라 그림으로 표현합니다.
- 플레이어는 채팅에 메시지를 보내 단어를 맞힙니다.
- 정답을 맞히면 점수를 받습니다.
  - 더 빨리 맞히면 추가 점수를 받습니다.
- 모든 라운드가 끝나면 최종 점수판에서 승자를 확인할 수 있습니다.

## 로컬 설치 및 설정

### 사전 준비
다음 프로그램이 설치되어 있어야 합니다.
- [Node.js](https://nodejs.org/) 14 이상
- [npm](https://www.npmjs.com/) 또는 [yarn](https://yarnpkg.com/)

### 절차
1. 저장소를 복제합니다.
   ```bash
   git clone <your-fork-url>
   ```
2. 프로젝트 디렉터리로 이동합니다.
   ```bash
   cd GuessIt
   ```
3. 의존성을 설치합니다.
   ```bash
   npm install
   ```
4. Firebase를 설정합니다.
   - [Firebase Console](https://console.firebase.google.com/)에서 Firebase 프로젝트를 만듭니다.
   - 이메일/비밀번호 인증을 활성화하고 Cloud Firestore를 설정합니다.
   - Firebase 설정값을 복사해 프로젝트의 `.env` 파일에 입력합니다.
   ```env
   REACT_APP_FIREBASE_API_KEY=your_api_key
   REACT_APP_FIREBASE_AUTH_DOMAIN=your_auth_domain
   REACT_APP_FIREBASE_PROJECT_ID=your_project_id
   REACT_APP_FIREBASE_STORAGE_BUCKET=your_storage_bucket
   REACT_APP_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
   REACT_APP_FIREBASE_APP_ID=your_app_id
   ```
5. 개발 서버를 시작합니다.
   ```bash
   npm start
   ```
6. 브라우저에서 `http://localhost:3000`을 열어 플레이합니다.

## 사용 방법

1. **로그인:** 이메일과 비밀번호로 로그인하거나 게스트로 플레이합니다.
2. **게임 참가 또는 개설:**
   - 게임을 열려면 "Host Game"을 클릭하고 초대 링크나 QR 코드를 친구에게 공유합니다.
   - 게임에 참가하려면 "Join Game"을 클릭하고 초대 코드를 입력합니다.
3. **게임 진행:**
   - 호스트가 게임을 시작하면 플레이어가 돌아가며 그림을 그리고 정답을 맞힙니다.
   - 정답을 맞히면 점수를 받고, 빨리 맞히면 추가 점수를 받습니다.
   - 채팅으로 답을 제출하거나 다른 플레이어와 대화할 수 있습니다.
4. **게임 종료:**
   - 모든 라운드가 끝나면 최종 점수판에서 승자를 확인합니다.

## 사용 기술
- **프런트엔드:** React, React Router
- **백엔드:** Firebase Authentication, Firebase Cloud Firestore
- **스타일:** CSS Modules
- **기타 도구:** QR 코드 생성기

## 라이선스
이 프로젝트에는 [MIT 라이선스](LICENSE)가 적용됩니다.
