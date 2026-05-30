import { useState, useEffect, useRef } from "react";
import { db, storage } from "./firebase";
import {
  collection, addDoc, onSnapshot, doc, updateDoc,
  query, orderBy, serverTimestamp, where, getDocs, limit
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";

const FOUNDER_CODE = "공매창립2026";
const MEMBER_CODE  = "눈대신2026";

const NAVY="#1E4D8C", ACCENT="#F0A500", BG="#F4F7FC", WHITE="#FFFFFF";
const TEXT="#1a2333", MUTED="#6b7a99", BORDER="#dde3f0", OK="#2ecc71", NG="#e74c3c", GOLD="#F0A500";

const REGIONS=["서울","경기","인천","부산","대구","광주","대전","울산","세종","강원","충북","충남","전북","전남","경북","경남","제주"];
const TYPES=["아파트·빌라","단독·다가구","상가·근린","토지","공장·창고","기타"];
const GMTYPES=["압류공매","신탁공매","파산공매","일반경매","기타"];
const CHECKS=["외관 사진","점유 흔적","진입로 상태","차량 접근 여부","주변 시세","혐오시설 여부","관리사무소 확인","토지 경사도"];
const OCC=["공실 확인","거주 중","영업 중","확인 불가"];
const ENT=["양호 (차량 가능)","협소 (소형차만)","도보만 가능","맹지 의심","확인 불가"];
const EXT=["양호","노후하나 관리됨","훼손·방치","확인 불가"];
const sc=s=>s==="매칭 대기"?ACCENT:s==="진행 중"?"#2a6cc4":s==="완료"?OK:MUTED;

function Badge({l,c}){return <span style={{display:"inline-block",padding:"2px 10px",borderRadius:99,background:c+"22",color:c,fontSize:11,fontWeight:700}}>{l}</span>;}

function Sel({label,val,set,opts}){
  return <div style={{marginBottom:12}}>
    {label&&<div style={{fontSize:13,fontWeight:600,marginBottom:4}}>{label}</div>}
    <select value={val} onChange={e=>set(e.target.value)} style={{width:"100%",padding:"10px 12px",borderRadius:8,border:`1.5px solid ${BORDER}`,fontSize:14,background:WHITE,color:TEXT}}>
      <option value="">선택하세요</option>
      {opts.map(o=><option key={o} value={o}>{o}</option>)}
    </select>
  </div>;
}

function Txt({label,val,set,ph,type="text"}){
  return <div style={{marginBottom:12}}>
    {label&&<div style={{fontSize:13,fontWeight:600,marginBottom:4}}>{label}</div>}
    <input type={type} value={val} onChange={e=>set(e.target.value)} placeholder={ph}
      style={{width:"100%",padding:"10px 12px",borderRadius:8,border:`1.5px solid ${BORDER}`,fontSize:14,outline:"none"}}/>
  </div>;
}

function Ta({label,val,set,ph}){
  return <div style={{marginBottom:12}}>
    {label&&<div style={{fontSize:13,fontWeight:600,marginBottom:4}}>{label}</div>}
    <textarea value={val} onChange={e=>set(e.target.value)} placeholder={ph} rows={3}
      style={{width:"100%",padding:"10px 12px",borderRadius:8,border:`1.5px solid ${BORDER}`,fontSize:14,resize:"vertical",fontFamily:"inherit"}}/>
  </div>;
}

function CheckGroup({label,opts,val=[],set}){
  const tog=o=>val.includes(o)?set(val.filter(x=>x!==o)):set([...val,o]);
  return <div style={{marginBottom:12}}>
    {label&&<div style={{fontSize:13,fontWeight:600,marginBottom:6}}>{label}</div>}
    <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
      {opts.map(o=><div key={o} onClick={()=>tog(o)} style={{padding:"6px 12px",borderRadius:99,border:`1.5px solid ${val.includes(o)?NAVY:BORDER}`,background:val.includes(o)?NAVY+"15":WHITE,color:val.includes(o)?NAVY:MUTED,fontSize:12,fontWeight:600,cursor:"pointer"}}>{o}</div>)}
    </div>
  </div>;
}

export default function App(){
  const [screen,setScreen]=useState("login");
  const [user,setUser]=useState(null);
  const [reqs,setReqs]=useState([]);
  const [members,setMembers]=useState([]);
  const [detail,setDetail]=useState(null);

  // 로그인 상태 (신규 / 기존)
  const [loginMode,setLoginMode]=useState("returning"); // returning | new
  const [nick,setNick]=useState("");
  const [loginReg,setLoginReg]=useState("");
  const [inviteCode,setInviteCode]=useState("");
  const [loginErr,setLoginErr]=useState("");
  const [loginLoading,setLoginLoading]=useState(false);

  // 요청 등록
  const [step,setStep]=useState(1);
  const [fR,setFR]=useState(""); const [fC,setFC]=useState("");
  const [fT,setFT]=useState(""); const [fG,setFG]=useState("");
  const [fD,setFD]=useState(""); const [fI,setFI]=useState([]);
  const [fDl,setFDl]=useState(""); const [fRw,setFRw]=useState("");
  const [saving,setSaving]=useState(false);
  const [saveErr,setSaveErr]=useState("");
  const [saveDone,setSaveDone]=useState(false);

  // 리포트
  const [rOcc,setROcc]=useState(""); const [rEnt,setREnt]=useState("");
  const [rExt,setRExt]=useState(""); const [rMemo,setRMemo]=useState("");
  const [rPhotos,setRPhotos]=useState([]);
  const [rTarget,setRTarget]=useState(null);
  const [rSaving,setRSaving]=useState(false);
  const [rDone,setRDone]=useState(false);
  const fileRef=useRef();

  // Firestore 구독
  useEffect(()=>{
    if(!user) return;
    const q=query(collection(db,"requests"),orderBy("createdAt","desc"));
    const unsub=onSnapshot(q,snap=>{
      setReqs(snap.docs.map(d=>({id:d.id,...d.data()})));
    });
    const mUnsub=onSnapshot(collection(db,"members"),snap=>{
      setMembers(snap.docs.map(d=>({id:d.id,...d.data()})));
    });
    return ()=>{unsub();mUnsub();};
  },[user]);

  // 자동 로그인 (로컬 저장된 유저)
  useEffect(()=>{
    const s=sessionStorage.getItem("nd_u");
    if(s){setUser(JSON.parse(s));setScreen("feed");}
  },[]);

  // ── 기존 회원 로그인 (닉네임만)
  const doReturningLogin=async()=>{
    if(!nick.trim()){setLoginErr("닉네임을 입력해주세요.");return;}
    setLoginLoading(true); setLoginErr("");
    try {
      const q=query(collection(db,"members"),where("nick","==",nick.trim()),limit(1));
      const snap=await getDocs(q);
      if(snap.empty){
        setLoginErr("등록된 닉네임이 없습니다. 신규 가입을 선택해주세요.");
        setLoginLoading(false);return;
      }
      const data=snap.docs[0].data();
      const u={nick:data.nick,region:data.region,memberType:data.memberType};
      sessionStorage.setItem("nd_u",JSON.stringify(u));
      setUser(u); setScreen("feed");
    } catch(e){setLoginErr("오류가 발생했습니다. 다시 시도해주세요.");}
    setLoginLoading(false);
  };

  // ── 신규 가입 (초대코드 필요)
  const doNewJoin=async()=>{
    if(!nick.trim()||!loginReg||!inviteCode.trim()){
      setLoginErr("모든 항목을 입력해주세요.");return;
    }
    let memberType="";
    if(inviteCode.trim()===FOUNDER_CODE) memberType="founder";
    else if(inviteCode.trim()===MEMBER_CODE) memberType="member";
    else {setLoginErr("초대 코드가 올바르지 않습니다.");return;}

    setLoginLoading(true); setLoginErr("");
    try {
      // 닉네임 중복 확인
      const q=query(collection(db,"members"),where("nick","==",nick.trim()),limit(1));
      const snap=await getDocs(q);
      if(!snap.empty){
        setLoginErr("이미 사용 중인 닉네임입니다.");
        setLoginLoading(false);return;
      }
      await addDoc(collection(db,"members"),{
        nick:nick.trim(), region:loginReg, memberType,
        given:0, received:0, joinedAt:serverTimestamp()
      });
      const u={nick:nick.trim(),region:loginReg,memberType};
      sessionStorage.setItem("nd_u",JSON.stringify(u));
      setUser(u); setScreen("feed");
    } catch(e){setLoginErr("오류가 발생했습니다. 다시 시도해주세요.");}
    setLoginLoading(false);
  };

  const resetForm=()=>{
    setStep(1);setFR("");setFC("");setFT("");setFG("");setFD("");
    setFI([]);setFDl("");setFRw("");setSaveErr("");setSaveDone(false);
  };

  const doRegister=async()=>{
    if(saving) return;
    setSaving(true); setSaveErr("");
    try {
      await addDoc(collection(db,"requests"),{
        region:fR, city:fC, type:fT, gongmae:fG||"기타",
        items:fI, detail:fD, deadline:fDl, reward:fRw,
        requester:user.nick, requesterType:user.memberType,
        status:"매칭 대기", reqId:`REQ-${String(Date.now()).slice(-4)}`,
        acceptor:"", createdAt:serverTimestamp()
      });
      setSaveDone(true);
    } catch(e){setSaveErr(`등록 실패: ${e.message}`);}
    setSaving(false);
  };

  const doAccept=async(req)=>{
    try {
      await updateDoc(doc(db,"requests",req.id),{status:"진행 중",acceptor:user.nick});
      setDetail(null); setScreen("feed");
    } catch(e){}
  };

  const doReport=async()=>{
    if(!rTarget||rSaving) return;
    setRSaving(true);
    try {
      const photoUrls=[];
      for(const f of rPhotos){
        const r=ref(storage,`reports/${rTarget.id}/${Date.now()}_${f.name}`);
        await uploadBytes(r,f);
        photoUrls.push(await getDownloadURL(r));
      }
      await addDoc(collection(db,"reports"),{
        requestId:rTarget.id, reqId:rTarget.reqId,
        reporter:user.nick, requester:rTarget.requester,
        region:rTarget.region, city:rTarget.city,
        occupancy:rOcc, entrance:rEnt, exterior:rExt,
        memo:rMemo, photoUrls, createdAt:serverTimestamp()
      });
      await updateDoc(doc(db,"requests",rTarget.id),{status:"완료",completedAt:serverTimestamp()});
      setRDone(true);
    } catch(e){}
    setRSaving(false);
  };

  const canStep1=fR&&fC&&fT;
  const canStep2=fI.length>0&&fDl&&fRw;
  const myAccepted=reqs.filter(r=>r.acceptor===user?.nick&&r.status==="진행 중");
  const founders=members.filter(m=>m.memberType==="founder");
  const regularMembers=members.filter(m=>m.memberType==="member");
  const goScreen=(s)=>{ if(s==="register") resetForm(); setScreen(s); };

  // ── 로그인 화면 ──
  if(screen==="login") return (
    <div style={{minHeight:"100vh",background:NAVY,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:24,fontFamily:"'Noto Sans KR',sans-serif"}}>
      <div style={{textAlign:"center",marginBottom:32}}>
        <div style={{fontSize:56}}>👁</div>
        <div style={{fontSize:40,fontWeight:900,color:WHITE,letterSpacing:-1}}>눈대신</div>
        <div style={{fontSize:13,color:"rgba(255,255,255,0.7)",marginTop:6}}>현장을 대신 봐드립니다</div>
      </div>
      <div style={{background:WHITE,borderRadius:16,padding:"24px 20px",width:"100%",maxWidth:400}}>

        {/* 탭 */}
        <div style={{display:"flex",background:BG,borderRadius:10,padding:3,marginBottom:20}}>
          {[["returning","기존 회원"],["new","신규 가입"]].map(([k,l])=>(
            <div key={k} onClick={()=>{setLoginMode(k);setLoginErr("");}} style={{flex:1,textAlign:"center",padding:"9px",borderRadius:8,background:loginMode===k?WHITE:"transparent",color:loginMode===k?NAVY:MUTED,fontWeight:loginMode===k?700:500,fontSize:14,cursor:"pointer",boxShadow:loginMode===k?"0 1px 4px rgba(0,0,0,0.08)":"none"}}>
              {l}
            </div>
          ))}
        </div>

        {loginErr&&<div style={{background:NG+"15",border:`1px solid ${NG}`,borderRadius:8,padding:"10px 12px",marginBottom:12,fontSize:13,color:NG,fontWeight:600}}>{loginErr}</div>}

        {/* 기존 회원 */}
        {loginMode==="returning"&&(
          <>
            <div style={{fontSize:13,color:MUTED,marginBottom:12,lineHeight:1.6}}>이전에 가입하셨다면 닉네임만 입력하세요.</div>
            <Txt label="카페 닉네임" val={nick} set={setNick} ph="네이버 카페 닉네임"/>
            <button onClick={doReturningLogin} disabled={loginLoading}
              style={{width:"100%",background:NAVY,color:WHITE,border:"none",borderRadius:8,padding:"13px",fontSize:15,fontWeight:700,cursor:"pointer",opacity:loginLoading?0.7:1}}>
              {loginLoading?"확인 중...":"로그인"}
            </button>
          </>
        )}

        {/* 신규 가입 */}
        {loginMode==="new"&&(
          <>
            <div style={{fontSize:13,color:MUTED,marginBottom:12,lineHeight:1.6}}>처음 가입하신다면 초대 코드가 필요합니다.</div>
            <Txt label="카페 닉네임" val={nick} set={setNick} ph="네이버 카페 닉네임"/>
            <Sel label="거주 지역" val={loginReg} set={setLoginReg} opts={REGIONS}/>
            <Txt label="초대 코드" val={inviteCode} set={setInviteCode} ph="채팅방 공지의 초대 코드" type="password"/>
            <button onClick={doNewJoin} disabled={loginLoading}
              style={{width:"100%",background:NAVY,color:WHITE,border:"none",borderRadius:8,padding:"13px",fontSize:15,fontWeight:700,cursor:"pointer",opacity:loginLoading?0.7:1}}>
              {loginLoading?"처리 중...":"가입하기"}
            </button>
          </>
        )}

        <div style={{fontSize:11,color:MUTED,marginTop:12,textAlign:"center"}}>공매아재아카데미 평생회원 전용</div>
      </div>
    </div>
  );

  // ── 상세 ──
  if(screen==="detail"&&detail) return (
    <div style={{maxWidth:480,margin:"0 auto",minHeight:"100vh",background:BG,fontFamily:"'Noto Sans KR',sans-serif"}}>
      <div style={{background:NAVY,padding:"18px 16px",color:WHITE,display:"flex",alignItems:"center",gap:12}}>
        <span onClick={()=>goScreen("feed")} style={{cursor:"pointer",fontSize:24}}>←</span>
        <div><div style={{fontSize:11,opacity:0.7}}>{detail.reqId}</div><div style={{fontSize:18,fontWeight:900}}>{detail.region} {detail.city}</div></div>
      </div>
      <div style={{padding:"14px 14px 30px"}}>
        <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"16px",marginBottom:10}}>
          <div style={{display:"flex",gap:6,marginBottom:10,flexWrap:"wrap"}}>
            <Badge l={detail.type} c={NAVY}/>
            <Badge l={detail.gongmae} c={MUTED}/>
            <Badge l={detail.status} c={sc(detail.status)}/>
            {detail.requesterType==="founder"&&<Badge l="👑 창립멤버" c={GOLD}/>}
          </div>
          <div style={{fontSize:13,color:MUTED,marginBottom:4}}>요청 내용</div>
          <div style={{fontSize:14,lineHeight:1.7}}>{detail.detail||"내용 없음"}</div>
        </div>
        <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"16px",marginBottom:10}}>
          <div style={{fontSize:13,fontWeight:700,marginBottom:10}}>확인 항목</div>
          {(detail.items||[]).map(i=>(
            <div key={i} style={{display:"flex",gap:8,padding:"6px 0",borderBottom:`1px solid ${BORDER}`,alignItems:"center"}}>
              <div style={{width:6,height:6,borderRadius:99,background:NAVY}}/><div style={{fontSize:13}}>{i}</div>
            </div>
          ))}
        </div>
        <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"16px",marginBottom:16}}>
          <div style={{display:"flex",justifyContent:"space-between"}}>
            <div><div style={{fontSize:11,color:MUTED}}>기한</div><div style={{fontSize:14,fontWeight:700}}>{detail.deadline}</div></div>
            <div><div style={{fontSize:11,color:MUTED}}>사례</div><div style={{fontSize:14,fontWeight:700,color:ACCENT}}>{detail.reward}</div></div>
            <div><div style={{fontSize:11,color:MUTED}}>요청자</div><div style={{fontSize:14,fontWeight:700}}>{detail.requester}</div></div>
          </div>
        </div>
        {detail.status==="매칭 대기"&&detail.requester!==user.nick&&(
          <button onClick={()=>doAccept(detail)} style={{width:"100%",background:NAVY,color:WHITE,border:"none",borderRadius:10,padding:"14px",fontSize:15,fontWeight:700,cursor:"pointer"}}>
            이 물건 임장 수락하기
          </button>
        )}
        {detail.requester===user.nick&&(
          <div style={{background:ACCENT+"15",border:`1.5px solid ${ACCENT}`,borderRadius:10,padding:14,textAlign:"center"}}>
            <div style={{fontSize:13,fontWeight:700,color:ACCENT}}>내가 등록한 요청 · {detail.status}</div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div style={{maxWidth:480,margin:"0 auto",minHeight:"100vh",background:BG,fontFamily:"'Noto Sans KR',sans-serif"}}>
      <div style={{paddingBottom:60}}>

        {/* ── 피드 ── */}
        {screen==="feed"&&(
          <div>
            <div style={{background:NAVY,padding:"20px 16px 16px",color:WHITE}}>
              <div style={{fontSize:11,opacity:0.6,letterSpacing:2,marginBottom:2}}>NUNDESHIN · 눈대신</div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div style={{fontSize:22,fontWeight:900}}>임장 요청 피드</div>
                {user?.memberType==="founder"&&<span style={{fontSize:11,background:GOLD+"33",color:GOLD,padding:"3px 10px",borderRadius:99,fontWeight:700}}>👑 창립멤버</span>}
              </div>
              <div style={{display:"flex",gap:10,marginTop:12}}>
                {[["매칭 대기","대기"],["진행 중","진행"],["완료","완료"]].map(([s,l])=>(
                  <div key={s} style={{flex:1,background:"rgba(255,255,255,0.15)",borderRadius:10,padding:"8px",textAlign:"center"}}>
                    <div style={{fontSize:20,fontWeight:900}}>{reqs.filter(r=>r.status===s).length}</div>
                    <div style={{fontSize:10,opacity:0.8}}>{l}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{padding:"12px 14px 90px"}}>
              {reqs.length===0&&(
                <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"40px",textAlign:"center",color:MUTED}}>
                  <div style={{fontSize:32}}>📭</div>
                  <div style={{marginTop:8,fontWeight:600}}>아직 요청이 없습니다</div>
                </div>
              )}
              {reqs.map(r=>(
                <div key={r.id} onClick={()=>{setDetail(r);setScreen("detail");}}
                  style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"16px 18px",marginBottom:10,cursor:"pointer",boxShadow:"0 1px 4px rgba(30,77,140,0.06)"}}>
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
                    <div>
                      <div style={{fontSize:11,color:MUTED,marginBottom:2,display:"flex",alignItems:"center"}}>
                        {r.reqId}
                        {r.requesterType==="founder"&&<span style={{marginLeft:6,fontSize:10,background:GOLD+"22",color:GOLD,padding:"1px 6px",borderRadius:99,fontWeight:700}}>👑</span>}
                      </div>
                      <div style={{fontSize:16,fontWeight:800}}>{r.region} {r.city}</div>
                    </div>
                    <Badge l={r.status} c={sc(r.status)}/>
                  </div>
                  <div style={{display:"flex",gap:6,marginBottom:8}}>
                    <Badge l={r.type} c={NAVY}/><Badge l={r.gongmae||"기타"} c={MUTED}/>
                  </div>
                  <div style={{display:"flex",justifyContent:"space-between"}}>
                    <div style={{fontSize:12,color:MUTED}}>요청자: <b style={{color:TEXT}}>{r.requester}</b></div>
                    <div style={{fontSize:12,fontWeight:700,color:ACCENT}}>{r.reward}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 요청 등록 ── */}
        {screen==="register"&&(
          <div>
            <div style={{background:NAVY,padding:"20px 16px 16px",color:WHITE}}>
              <div style={{fontSize:20,fontWeight:900}}>임장 요청 등록</div>
              <div style={{display:"flex",marginTop:12}}>
                {[1,2].map(n=>(
                  <div key={n} style={{flex:1,textAlign:"center"}}>
                    <div style={{width:26,height:26,borderRadius:99,background:step>=n?ACCENT:"rgba(255,255,255,0.2)",fontSize:12,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto",color:WHITE}}>{n}</div>
                    <div style={{fontSize:10,marginTop:3,opacity:step>=n?1:0.5}}>{["물건 정보","확인 항목"][n-1]}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{padding:"14px 14px 90px"}}>
              {saveDone?(
                <div style={{textAlign:"center",padding:"40px 20px"}}>
                  <div style={{fontSize:60,marginBottom:16}}>✅</div>
                  <div style={{fontSize:22,fontWeight:900,color:NAVY,marginBottom:8}}>등록 완료!</div>
                  <div style={{fontSize:14,color:MUTED,lineHeight:1.8,marginBottom:32}}>{fR} {fC}<br/>지역 회원에게 알림이 발송됩니다.</div>
                  <button onClick={()=>goScreen("feed")} style={{width:"100%",background:NAVY,color:WHITE,border:"none",borderRadius:10,padding:"15px",fontSize:16,fontWeight:700,cursor:"pointer",marginBottom:12}}>피드로 가기</button>
                  <button onClick={resetForm} style={{width:"100%",background:"none",color:NAVY,border:`1.5px solid ${NAVY}`,borderRadius:10,padding:"13px",fontSize:14,fontWeight:600,cursor:"pointer"}}>새 요청 등록</button>
                </div>
              ):step===1?(
                <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"18px"}}>
                  <Sel label="소재지 시·도 *" val={fR} set={setFR} opts={REGIONS}/>
                  <Txt label="시·군·구·동 *" val={fC} set={setFC} ph="예) 화성시 봉담읍"/>
                  <Sel label="물건 종류 *" val={fT} set={setFT} opts={TYPES}/>
                  <Sel label="공매 유형" val={fG} set={setFG} opts={GMTYPES}/>
                  <Ta label="물건 설명" val={fD} set={setFD} ph="권리관계, 입찰 고민 등"/>
                  <button onClick={()=>{if(canStep1){setStep(2);window.scrollTo(0,0);}}} disabled={!canStep1}
                    style={{width:"100%",background:canStep1?NAVY:BORDER,color:WHITE,border:"none",borderRadius:8,padding:"13px",fontSize:14,fontWeight:700,cursor:canStep1?"pointer":"not-allowed"}}>
                    다음 →
                  </button>
                </div>
              ):(
                <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"18px"}}>
                  {fI.length===0&&<div style={{background:"#fff8e1",border:"1px solid #ffc107",borderRadius:8,padding:"10px 12px",marginBottom:12,fontSize:13,color:"#7a5c00",fontWeight:600}}>👆 확인 항목을 1개 이상 선택해주세요</div>}
                  {saveErr&&<div style={{background:NG+"15",border:`1px solid ${NG}`,borderRadius:8,padding:"10px 12px",marginBottom:12,fontSize:13,color:NG}}>{saveErr}</div>}
                  <CheckGroup label="확인 항목 * (1개 이상)" opts={CHECKS} val={fI} set={setFI}/>
                  <Sel label="희망 기한 *" val={fDl} set={setFDl} opts={["2일 이내","3일 이내","5일 이내","1주일 이내","2주일 이내"]}/>
                  <Sel label="사례 *" val={fRw} set={setFRw} opts={["없음(품앗이)","커피 한 잔","교통비","협의"]}/>
                  <div style={{fontSize:12,color:MUTED,padding:"8px 10px",background:BG,borderRadius:8,marginBottom:14}}>
                    항목 {fI.length}개 | 기한: {fDl||"미선택"} | 사례: {fRw||"미선택"}
                  </div>
                  <div style={{display:"flex",gap:8}}>
                    <button onClick={()=>setStep(1)} style={{flexShrink:0,background:"none",color:NAVY,border:`1.5px solid ${NAVY}`,borderRadius:8,padding:"11px 16px",fontSize:13,fontWeight:600,cursor:"pointer"}}>← 이전</button>
                    <button onClick={doRegister} disabled={!canStep2||saving}
                      style={{flex:1,background:canStep2&&!saving?NAVY:BORDER,color:WHITE,border:"none",borderRadius:8,padding:"12px",fontSize:14,fontWeight:700,cursor:canStep2&&!saving?"pointer":"not-allowed"}}>
                      {saving?"저장 중...":"요청 등록하기"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── 리포트 ── */}
        {screen==="report"&&(
          <div>
            <div style={{background:NAVY,padding:"20px 16px",color:WHITE}}>
              <div style={{fontSize:20,fontWeight:900}}>임장 리포트 제출</div>
            </div>
            <div style={{padding:"14px 14px 90px"}}>
              {rDone?(
                <div style={{textAlign:"center",padding:"40px 20px"}}>
                  <div style={{fontSize:60,marginBottom:16}}>🎉</div>
                  <div style={{fontSize:22,fontWeight:900,color:NAVY,marginBottom:8}}>리포트 제출 완료</div>
                  <button onClick={()=>{setRDone(false);setRTarget(null);setROcc("");setREnt("");setRExt("");setRMemo("");setRPhotos([]);goScreen("feed");}}
                    style={{width:"100%",background:NAVY,color:WHITE,border:"none",borderRadius:10,padding:"14px",fontSize:15,fontWeight:700,cursor:"pointer"}}>
                    피드로 가기
                  </button>
                </div>
              ):myAccepted.length===0?(
                <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"40px",textAlign:"center",color:MUTED}}>
                  <div style={{fontSize:28}}>📋</div>
                  <div style={{marginTop:8}}>진행 중인 임장이 없습니다</div>
                </div>
              ):(
                <div>
                  <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"16px",marginBottom:14}}>
                    <div style={{fontSize:13,fontWeight:700,marginBottom:8}}>제출할 물건 선택</div>
                    {myAccepted.map(r=>(
                      <div key={r.id} onClick={()=>setRTarget(r)}
                        style={{padding:"10px 12px",borderRadius:8,border:`1.5px solid ${rTarget?.id===r.id?NAVY:BORDER}`,background:rTarget?.id===r.id?NAVY+"08":WHITE,marginBottom:6,cursor:"pointer"}}>
                        <div style={{fontSize:14,fontWeight:700}}>{r.region} {r.city}</div>
                        <div style={{fontSize:12,color:MUTED}}>{r.reqId} · {r.type}</div>
                      </div>
                    ))}
                  </div>
                  {rTarget&&(
                    <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"18px"}}>
                      <Sel label="점유 현황 *" val={rOcc} set={setROcc} opts={OCC}/>
                      <Sel label="진입로 상태 *" val={rEnt} set={setREnt} opts={ENT}/>
                      <Sel label="외관 상태 *" val={rExt} set={setRExt} opts={EXT}/>
                      <Ta label="현장 메모" val={rMemo} set={setRMemo} ph="현장에서 직접 느낀 것, 주변 정보 등"/>
                      <div style={{marginBottom:14}}>
                        <div style={{fontSize:13,fontWeight:600,marginBottom:6}}>사진 첨부 (최대 10장)</div>
                        <input type="file" accept="image/*" multiple ref={fileRef} onChange={e=>setRPhotos(Array.from(e.target.files).slice(0,10))} style={{display:"none"}}/>
                        <button onClick={()=>fileRef.current.click()} style={{background:BG,border:`1.5px solid ${BORDER}`,borderRadius:8,padding:"10px 16px",fontSize:13,cursor:"pointer",color:NAVY,fontWeight:600}}>
                          사진 선택 ({rPhotos.length}장)
                        </button>
                      </div>
                      <button onClick={doReport} disabled={!rOcc||!rEnt||!rExt||rSaving}
                        style={{width:"100%",background:rOcc&&rEnt&&rExt&&!rSaving?NAVY:BORDER,color:WHITE,border:"none",borderRadius:8,padding:"13px",fontSize:14,fontWeight:700,cursor:rOcc&&rEnt&&rExt&&!rSaving?"pointer":"not-allowed"}}>
                        {rSaving?"제출 중...":"리포트 제출하기"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── 회원 목록 ── */}
        {screen==="members"&&(
          <div>
            <div style={{background:NAVY,padding:"20px 16px 16px",color:WHITE}}>
              <div style={{fontSize:20,fontWeight:900}}>회원 현황</div>
              <div style={{display:"flex",gap:10,marginTop:12}}>
                <div style={{flex:1,background:"rgba(255,255,255,0.15)",borderRadius:10,padding:"10px",textAlign:"center"}}>
                  <div style={{fontSize:22,fontWeight:900,color:GOLD}}>{founders.length}</div>
                  <div style={{fontSize:10,opacity:0.8}}>👑 창립멤버</div>
                </div>
                <div style={{flex:1,background:"rgba(255,255,255,0.15)",borderRadius:10,padding:"10px",textAlign:"center"}}>
                  <div style={{fontSize:22,fontWeight:900}}>{regularMembers.length}</div>
                  <div style={{fontSize:10,opacity:0.8}}>멤버</div>
                </div>
                <div style={{flex:1,background:"rgba(255,255,255,0.15)",borderRadius:10,padding:"10px",textAlign:"center"}}>
                  <div style={{fontSize:22,fontWeight:900}}>{members.length}</div>
                  <div style={{fontSize:10,opacity:0.8}}>전체</div>
                </div>
              </div>
            </div>
            <div style={{padding:"12px 14px 90px"}}>
              {founders.length>0&&(
                <>
                  <div style={{fontSize:13,fontWeight:700,color:GOLD,marginBottom:8,marginTop:4}}>👑 창립멤버 {founders.length}명</div>
                  {founders.map(m=>(
                    <div key={m.id} style={{background:WHITE,borderRadius:12,border:`1px solid ${GOLD}33`,padding:"12px 16px",marginBottom:8,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                      <div>
                        <div style={{fontSize:14,fontWeight:700}}>{m.nick}</div>
                        <div style={{fontSize:12,color:MUTED}}>{m.region}</div>
                      </div>
                      <span style={{fontSize:10,background:GOLD+"22",color:GOLD,padding:"3px 8px",borderRadius:99,fontWeight:700}}>👑 창립</span>
                    </div>
                  ))}
                </>
              )}
              {regularMembers.length>0&&(
                <>
                  <div style={{fontSize:13,fontWeight:700,color:MUTED,marginBottom:8,marginTop:16}}>멤버 {regularMembers.length}명</div>
                  {regularMembers.map(m=>(
                    <div key={m.id} style={{background:WHITE,borderRadius:12,border:`1px solid ${BORDER}`,padding:"12px 16px",marginBottom:8,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                      <div>
                        <div style={{fontSize:14,fontWeight:700}}>{m.nick}</div>
                        <div style={{fontSize:12,color:MUTED}}>{m.region}</div>
                      </div>
                      <span style={{fontSize:10,background:"#6b7a9922",color:MUTED,padding:"3px 8px",borderRadius:99,fontWeight:700}}>멤버</span>
                    </div>
                  ))}
                </>
              )}
              {members.length===0&&(
                <div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"40px",textAlign:"center",color:MUTED}}>
                  <div style={{fontSize:13}}>아직 가입한 회원이 없습니다</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── 내 활동 ── */}
        {screen==="mypage"&&(()=>{
          const mine=reqs.filter(r=>r.requester===user.nick);
          const given=reqs.filter(r=>r.acceptor===user.nick&&r.status==="완료").length;
          const received=mine.filter(r=>r.status==="완료").length;
          const bal=given-received;
          return <div>
            <div style={{background:NAVY,padding:"24px 16px 20px",color:WHITE}}>
              <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:16}}>
                <div style={{width:50,height:50,borderRadius:99,background:"rgba(255,255,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:24}}>👤</div>
                <div>
                  <div style={{display:"flex",alignItems:"center"}}>
                    <div style={{fontSize:18,fontWeight:900}}>{user.nick}</div>
                    {user.memberType==="founder"&&<span style={{marginLeft:8,fontSize:11,background:GOLD+"33",color:GOLD,padding:"2px 8px",borderRadius:99,fontWeight:700}}>👑 창립멤버</span>}
                  </div>
                  <div style={{fontSize:12,opacity:0.75,marginTop:2}}>{user.region} · 평생회원</div>
                </div>
              </div>
              <div style={{display:"flex",gap:10}}>
                {[[given,"도움 준"],[received,"도움 받"],[bal,"품앗이 잔고"]].map(([v,l],i)=>(
                  <div key={l} style={{flex:1,background:"rgba(255,255,255,0.15)",borderRadius:10,padding:"10px",textAlign:"center"}}>
                    <div style={{fontSize:20,fontWeight:900,color:i===2&&bal<0?"#ffaaaa":"white"}}>{i===2&&bal>0?"+":""}{v}</div>
                    <div style={{fontSize:10,opacity:0.8}}>{l}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{padding:"14px 14px 90px"}}>
              <div style={{fontSize:15,fontWeight:800,marginBottom:10}}>내 요청 현황</div>
              {mine.length===0
                ?<div style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"30px",textAlign:"center",color:MUTED}}>등록한 요청이 없습니다</div>
                :mine.map(r=>(
                  <div key={r.id} onClick={()=>{setDetail(r);setScreen("detail");}}
                    style={{background:WHITE,borderRadius:14,border:`1px solid ${BORDER}`,padding:"14px 16px",marginBottom:10,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <div><div style={{fontSize:14,fontWeight:700}}>{r.region} {r.city}</div><div style={{fontSize:12,color:MUTED}}>{r.type}</div></div>
                    <Badge l={r.status} c={sc(r.status)}/>
                  </div>
                ))
              }
            </div>
          </div>;
        })()}
      </div>

      {/* ── 네비 ── */}
      <div style={{position:"fixed",bottom:0,left:0,right:0,background:WHITE,borderTop:`1px solid ${BORDER}`,display:"flex",zIndex:100,maxWidth:480,margin:"0 auto"}}>
        {[{id:"feed",icon:"📋",label:"피드"},{id:"register",icon:"➕",label:"요청등록"},{id:"report",icon:"📝",label:"리포트"},{id:"members",icon:"👥",label:"회원목록"},{id:"mypage",icon:"👤",label:"내활동"}].map(t=>(
          <div key={t.id} onClick={()=>goScreen(t.id)}
            style={{flex:1,padding:"8px 2px 6px",textAlign:"center",cursor:"pointer",borderTop:`3px solid ${screen===t.id?NAVY:"transparent"}`,color:screen===t.id?NAVY:MUTED}}>
            <div style={{fontSize:16}}>{t.icon}</div>
            <div style={{fontSize:9,fontWeight:screen===t.id?700:500,marginTop:1}}>{t.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
