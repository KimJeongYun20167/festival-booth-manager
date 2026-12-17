(function () {
  'use strict';

  // 참가 동아리 안내표의 공개 정보.
  const entries = [
    ["club01","Chem Is Try","흑백 분자 요리사","1-5","화학실험을 통한 물질의 성질과 원리 이해"],
    ["club02","Clavis","클라비순채","1-2","다양한 학문 분야별 수학 탐구"],
    ["club03","D.P.","꿈팔이 포장마차","2-1","진로탐색활동, 진로융합탐구실험, 독서토론 및 토의"],
    ["club05","INNOBIZ","INNOBIZ2026: A Year of Insight","2-4","기업분석, 국가경제정책 탐구 등 경제 흐름 분석"],
    ["club06","INSIGHT","작전명: 메리크리스마스!","2-2","국제문제 이해 증진 및 국제문화 교류"],
    ["club07","L.I.G.","L(IG)의 선물을 가져가!","물지실(4층)","미생물과 약물 전달 물질을 심화 탐구"],
    ["club09","M.V.P","말랑이 MVP는 누구?!","2-7","미디어 제작 탐구 및 직접 제작"],
    ["club10","NBRC","MERRY BIO-MAS EVE","화생실(4층)","생물과학 전반에 대한 탐구 활동 및 진로 탐색"],
    ["club11","NEBS","누가 진실을 감추는가 : 나인가?","1-3","다양한 매체 활용을 통한 심화 탐구 및 활용"],
    ["club12","Nurse I Am","간식 처방해드립니다!","1-6","간호 의료 보건동아리"],
    ["club13","Polaris","지구 한 입 과일 산도","2-3","세계문화 이해와 글로벌이슈 탐구를 통한 세계 시민 의식 함양"],
    ["club14","S.I.S.","SIS의 유혹","2-5","운동과 과학을 융합한 탐구활동"],
    ["club15","T.L.","헤어 나올 수 없는 매력","2-8","헤어 미용과 메이크업 실습 및 탐구"],
    ["club16","뉴턴","뉴턴의 랜덤 야르주스","2-6","수학, 과학 융합 교육 동아리"],
    ["club19","심장","‘나여 왁뿌볼’ · 마음을 말랑하게, 스트레스는 바삭하게!","1-8","심리학 지식 습득과 활동을 통한 진로 탐색"],
    ["club21","이슈있슈","블러핑 미스터리: 최후의 변론","1-4","사회/과학 이슈에 대한 심층 탐구"],
    ["club22","인문이문","향수 품은 거북이","1-7","융합적 통찰력 향상 및 진로 구체화 활동"],
    ["club23","일본문화및탐구동아리","니혼니오이데 (にほんに おいで)","1-1","일본 문화를 체험하며 심층 탐구하는 동아리"]
  ];
  const aliases = new Map([
    ['IVECA', 'INSIGHT'],
    ['일본문화탐구동아리', '일본문화및탐구동아리'],
    ['폴라리스', 'POLARIS'],
    ['이노비즈', 'INNOBIZ']
  ]);

  function normalize(name) {
    const key = String(name || '').normalize('NFKC').toUpperCase().replace(/[\s.]/g, '');
    return aliases.get(key) || key;
  }

  const details = new Map(entries.map(([, name, boothName, location, description]) =>
    [normalize(name), { boothName, location, description }]
  ));
  const byId = new Map(entries.map(([id, name, boothName, location, description]) =>
    [id, { id, name, boothName, location, description }]
  ));

  const excluded = new Set(['미토피아', 'EPC']);

  window.festivalBoothCapacity = 14;
  window.festivalBoothInfo = id => byId.get(id);
  window.festivalBooths = () => Array.from(byId.values());
  window.festivalBoothExcluded = booth => excluded.has(normalize(booth?.name));

  window.festivalBoothDetails = function (booth) {
    const official = details.get(normalize(booth.name));
    return official ? { ...booth, ...official } : booth;
  };
})();
