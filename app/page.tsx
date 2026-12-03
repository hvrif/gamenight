"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function Home() {
  const r = useRouter();
  const [code, setCode] = useState("");
  const [adult, setAdult] = useState<boolean | null>(null);
  const [nope, setNope] = useState(false);
  useEffect(() => setAdult(localStorage.getItem("adult") === "1"), []);

  const host = () => {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const c = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
    r.push(`/host/${c}`);
  };
  const yes = () => {
    localStorage.setItem("adult", "1");
    setAdult(true);
  };

  return (
    <main className="stage">
      <div className="hero">
        <div className="logo huge">PARTY<span>NIGHT</span></div>
        <p className="tag">The unhinged party game show. One big screen, everyone&apos;s phones, zero chill. <span className="badge18">18+</span></p>
      </div>

      {adult === false && (
        <div className="card" style={{ maxWidth: 520 }}>
          {nope ? (
            <div className="mid">Come back when you&apos;re older 👋</div>
          ) : (
            <>
              <div className="mid">This show contains dark humour, swearing and adult jokes. Are you 18 or older?</div>
              <div className="row">
                <button className="yes" onClick={yes}>Yes, I&apos;m 18+</button>
                <button className="no" onClick={() => setNope(true)}>No</button>
              </div>
            </>
          )}
        </div>
      )}

      {adult && (
        <div className="split">
          <div className="card">
            <div style={{ fontSize: "3.5rem" }}>📺</div>
            <h1>Host the show</h1>
            <p className="muted">On the iPad / TV everyone can see</p>
            <button onClick={host}>Host a game</button>
          </div>
          <div className="card">
            <div style={{ fontSize: "3.5rem" }}>📱</div>
            <h1>Join on your phone</h1>
            <div className="row">
              <input
                value={code}
                maxLength={4}
                placeholder="CODE"
                style={{ width: 150, textAlign: "center", letterSpacing: ".2em", fontFamily: "var(--display)" }}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
              <button className="alt" disabled={code.length !== 4} onClick={() => r.push(`/play?code=${code}`)}>Join</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
