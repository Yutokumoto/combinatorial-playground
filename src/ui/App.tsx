import { useState, useLayoutEffect } from 'react'
import { ChartNoAxesColumn, SlidersHorizontal, House } from 'lucide-react'
import { initial, type Setup } from '../puzzle/types'
import { start, type Session } from '../puzzle/session'
import { keepBest } from '../puzzle/records'
import { loadLogs, saveLog } from '../puzzle/log'
import { Challenges } from './Challenges'
import { Lobby, Tuner } from './Lobby'
import { Play } from './Play'
import { Logs, Results } from './Results'
import './app.css'

export default function App() {
  const [screen, show] = useState<'home' | 'play' | 'logs' | 'tuner' | 'result' | 'challenge'>('home')
  const [setup, change] = useState(() => {
    try {
      return { ...initial, instant: localStorage.getItem('playground.instant') === 'true' }
    } catch {
      return initial
    }
  })
  const [session, setSession] = useState<Session>()
  const [stored] = useState(() => {
    try {
      return loadLogs()
    } catch {
      return null
    }
  })
  const [storageError, warn] = useState(!stored)
  const [logs, setLogs] = useState<Session[]>(stored ?? [])
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])
  function play() {
    setSession(start(setup, matchMedia('(pointer: coarse)').matches ? 'touch' : 'pointer'))
    show('play')
  }
  function update(next: Session) {
    setSession(next)
    if (next.reason) {
      try {
        keepBest(next)
      } catch {
        warn(true)
      }
      show('result')
      try {
        setLogs(saveLog(next))
      } catch {
        setLogs((old) => [next, ...old])
        warn(true)
      }
    }
  }
  const home = () => show('home')
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <svg viewBox="0 0 40 40" width="38" aria-hidden="true">
              <path stroke="#294c42" strokeWidth="4" fill="none" d="M9 30L20 8L31 30Z" />
              <circle cx="20" cy="9" r="8" fill="#177666" />
              <circle cx="9" cy="30" r="8" fill="#e47443" />
              <circle cx="31" cy="30" r="8" fill="#eab54a" />
            </svg>
            Combinatorial Playground
          </div>
          {screen !== 'play' && (
            <nav>
              {screen !== 'home' && (
                <button onClick={home}>
                  <House size={17} />
                  ホーム
                </button>
              )}
              <button onClick={() => show('challenge')} aria-pressed={screen === 'challenge'}>
                Challenge
              </button>
              <button onClick={() => show('logs')} aria-pressed={screen === 'logs'}>
                <ChartNoAxesColumn size={18} />
                試遊記録
              </button>
              <button onClick={() => show('tuner')} aria-pressed={screen === 'tuner'}>
                <SlidersHorizontal size={17} />
                調整
              </button>
              <select
                aria-label="用語表示"
                value={setup.terms}
                onChange={(e) => change({ ...setup, terms: e.target.value as Setup['terms'] })}
              >
                <option value="一般">一般用語</option>
                <option value="併記">用語併記</option>
                <option value="数学">数学用語</option>
              </select>
            </nav>
          )}
        </div>
      </header>
      <main>
        {storageError && (
          <p role="alert">端末に保存できません。ページを離れる前に試遊記録を出力してください。</p>
        )}
        {screen === 'challenge' && <Challenges division={setup.division} terms={setup.terms} />}
        {screen === 'home' && <Lobby setup={setup} change={change} play={play} />}
        {screen === 'tuner' && <Tuner setup={setup} change={change} back={home} />}
        {screen === 'logs' && <Logs logs={logs} />}
        {screen === 'play' && session && (
          <Play key={session.id + ':' + session.level} session={session} update={update} />
        )}
        {screen === 'result' && session && <Results logs={logs} s={session} replay={play} back={home} />}
      </main>
      <footer>Combinatorial Playground　 /　 V0.P.2 試作版</footer>
    </>
  )
}
