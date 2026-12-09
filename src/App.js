import React from "react";
import { HashRouter as Router, Routes, Route } from "react-router-dom";
import MainPage from "./MainPage/MainPage";
import GameRoom from "./GameRoom/GameRoom";
import TeamSpeedQuiz from "./TeamSpeedQuiz/TeamSpeedQuiz";

function App() {
  return (
      <Router>
        <Routes>
          <Route path="/" element={<MainPage />} />
          <Route path="/room/:roomId" element={<GameRoom />} />
          <Route path="/team" element={<TeamSpeedQuiz />} />
          <Route path="/team/:roomId" element={<TeamSpeedQuiz />} />
        </Routes>
      </Router>
  );
}

export default App;
