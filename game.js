// Canvas setup
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
window.addEventListener("resize",()=>{canvas.width=window.innerWidth; canvas.height=window.innerHeight;});

// DOM elements
const menu=document.getElementById("menu");
const overlay=document.getElementById("overlay");
const overlayTitle=document.getElementById("overlay-title");
const overlaySub=document.getElementById("overlay-sub");
const restartBtn=document.getElementById("restart-btn");
const playerHealthBar=document.getElementById("player-health-bar");
const aiHealthBar=document.getElementById("ai-health-bar");
const playerScoreEl=document.getElementById("player-score");
const aiScoreEl=document.getElementById("ai-score");

// Game variables
let difficulty=2, running=false, player, ai;
let projectilesLeft=[], projectilesRight=[], particles=[];
let input={left:false,right:false};
let speedMultiplier=1, playerScore=0, aiScore=0, aiAlive=true;
let lastTs=0, startTime=Date.now();

// Constants
const PLAYER_MAX_HP=3, AI_MAX_HP=3;
const PROJECTILE_SIZE=28;
const PLAYER_WIDTH=50, PLAYER_HEIGHT=40;
const AI_WIDTH=50, AI_HEIGHT=40;

// Input
document.addEventListener("keydown",e=>{if(e.code==="ArrowLeft")input.left=true;if(e.code==="ArrowRight")input.right=true;});
document.addEventListener("keyup",e=>{if(e.code==="ArrowLeft")input.left=false;if(e.code==="ArrowRight")input.right=false;});

// Menu
menu.querySelectorAll("button[data-diff]").forEach(btn=>{
    btn.addEventListener("click",()=>{
        const diff=Number(btn.getAttribute("data-diff"));
        startGame(diff);
    });
});
restartBtn.addEventListener("click",()=>location.reload());

// Difficulty
function getConfig(diff){
    if(diff===1) return { aiSpeed:5, aiSkill:0.35, projMin:2, projMax:3 };
    if(diff===2) return { aiSpeed:14, aiSkill:0.75, projMin:3, projMax:4.5 };
    return { aiSpeed:25, aiSkill:1.2, projMin:5, projMax:8 };
}

// Start game
function startGame(diff){
    difficulty=diff;
    const cfg=getConfig(diff);
    menu.style.display="none";
    overlay.classList.add("hidden");
    running=true; speedMultiplier=1; playerScore=0; aiScore=0; aiAlive=true; particles=[];
    player={x:canvas.width/4-25,y:canvas.height-90,width:PLAYER_WIDTH,height:PLAYER_HEIGHT,speed:10,hp:PLAYER_MAX_HP};
    ai={x:canvas.width*3/4-25,y:canvas.height-90,width:AI_WIDTH,height:AI_HEIGHT,speed:cfg.aiSpeed,skill:cfg.aiSkill,targetX:canvas.width*3/4-25,hp:AI_MAX_HP};
    projectilesLeft=[]; projectilesRight=[];
    for(let i=0;i<6;i++){ projectilesLeft.push(makeProjectile(true,cfg)); projectilesRight.push(makeProjectile(false,cfg));}
    lastTs=0; startTime=Date.now();
    requestAnimationFrame(loop);
}

// Make projectile
function makeProjectile(isLeft,cfg){
    const half=canvas.width/2;
    return {x:isLeft?Math.random()*(half-PROJECTILE_SIZE-8)+8:half+Math.random()*(half-PROJECTILE_SIZE-8), y:-Math.random()*canvas.height-20, size:PROJECTILE_SIZE, speed: cfg.projMin+Math.random()*(cfg.projMax-cfg.projMin)};
}

// Helpers
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function rectsOverlap(a,b){return a.x<b.x+b.width && a.x+a.width>b.x && a.y<b.y+b.height && a.y+a.height>b.y;}

// Particles
function spawnParticles(x,y,color){
    for(let i=0;i<8;i++){particles.push({x,y,vx:(Math.random()-0.5)*4,vy:(Math.random()-0.5)*4,alpha:1,color,size:Math.random()*4+2});}
}
function updateParticles(dt){
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.alpha-=0.04*dt;});
    particles=particles.filter(p=>p.alpha>0);
}

// Update player
function updatePlayer(dt){ if(input.left)player.x-=player.speed*dt;if(input.right)player.x+=player.speed*dt;player.x=clamp(player.x,6,canvas.width/2-player.width-6);}

// Update AI (Improved)
function updateAI(dt){
    if(!aiAlive)return;
    const cfg=getConfig(difficulty);
    const threats=projectilesRight.filter(p=>p.y+p.size>=ai.y);

    let safeZones=[{start:canvas.width/2+10,end:canvas.width-ai.width-10}];
    threats.forEach(p=>{
        const projStart=p.x-10, projEnd=p.x+p.size+10;
        safeZones=safeZones.flatMap(zone=>{
            if(projEnd<zone.start||projStart>zone.end)return [zone];
            let zones=[];
            if(projStart>zone.start)zones.push({start:zone.start,end:projStart});
            if(projEnd<zone.end)zones.push({start:projEnd,end:zone.end});
            return zones;
        });
    });
    let targetZone=safeZones.reduce((a,b)=>(b.end-b.start)>(a.end-a.start)?b:a,safeZones[0]);
    const desiredX=(targetZone.start+targetZone.end)/2-ai.width/2;
    const factor=difficulty*0.12; // Harder = more precise
    ai.x+=(desiredX-ai.x)*factor*dt;
    ai.x=clamp(ai.x,canvas.width/2+10,canvas.width-ai.width-10);
}

// Update projectiles
function updateProjectiles(dt){
    const cfg=getConfig(difficulty);
    const elapsed=(Date.now()-startTime)/1000;
    speedMultiplier=1+elapsed*0.04;
    for(let i=projectilesLeft.length-1;i>=0;i--){
        const p=projectilesLeft[i];p.y+=p.speed*speedMultiplier*dt;
        if(p.y>canvas.height+60){projectilesLeft[i]=makeProjectile(true,cfg);continue;}
        if(rectsOverlap({x:p.x,y:p.y,width:p.size,height:p.size},player)){
            player.hp=Math.max(0,player.hp-1);
            spawnParticles(player.x+player.width/2,player.y+player.height/2,"#2ea3ff");
            projectilesLeft[i]=makeProjectile(true,cfg);
            updateHealthBars();
        }
    }
    for(let i=projectilesRight.length-1;i>=0;i--){
        const p=projectilesRight[i];p.y+=p.speed*speedMultiplier*dt;
        if(p.y>canvas.height+60){projectilesRight[i]=makeProjectile(false,cfg);continue;}
        if(aiAlive && rectsOverlap({x:p.x,y:p.y,width:p.size,height:p.size},ai)){
            ai.hp=Math.max(0,ai.hp-1);
            spawnParticles(ai.x+ai.width/2,ai.y+ai.height/2,"#4de0a8");
            projectilesRight[i]=makeProjectile(false,cfg);
            updateHealthBars();
        }
    }
    playerScore+=0.02*dt;if(aiAlive)aiScore+=0.02*dt;
}

// Render
function render(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle="#fef6e4";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle="#ffffff33";ctx.fillRect(canvas.width/2-5,0,10,canvas.height);

    // Projectiles
    projectilesLeft.forEach(p=>{ctx.fillStyle="#ff6b6b";ctx.beginPath();ctx.arc(p.x+p.size/2,p.y+p.size/2,p.size/2,0,Math.PI*2);ctx.fill();});
    projectilesRight.forEach(p=>{ctx.fillStyle="#ffb347";ctx.beginPath();ctx.arc(p.x+p.size/2,p.y+p.size/2,p.size/2,0,Math.PI*2);ctx.fill();});

    // Player
    ctx.save();ctx.shadowColor="#2ea3ff55";ctx.shadowBlur=12;ctx.fillStyle="#2ea3ff";ctx.fillRect(player.x,player.y,player.width,player.height);ctx.restore();

    // AI
    if(aiAlive){ctx.save();ctx.shadowColor="#4de0a855";ctx.shadowBlur=12;ctx.fillStyle="#4de0a8";ctx.fillRect(ai.x,ai.y,ai.width,ai.height);ctx.restore();}

    // Particles
    particles.forEach(p=>{ctx.globalAlpha=p.alpha;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;});
}

// Update UI
function updateHealthBars(){
    playerHealthBar.style.width=(player.hp/PLAYER_MAX_HP*100)+"%";
    aiHealthBar.style.width=aiAlive?(ai.hp/AI_MAX_HP*100)+"%":"0%";
    playerScoreEl.textContent="Score: "+Math.floor(playerScore);
    aiScoreEl.textContent=aiAlive?"AI: "+Math.floor(aiScore):"AI: DEAD";
}

// Game loop
function loop(ts){
    if(!running)return;
    const dt=(ts-lastTs)/16.67||1; lastTs=ts;

    updatePlayer(dt);
    updateAI(dt);
    updateProjectiles(dt);
    updateParticles(dt);
    render();
    updateHealthBars();

    if(aiAlive && ai.hp<=0){aiAlive=false; overlayTitle.textContent="YOU WIN!"; overlaySub.textContent="Final Score: "+Math.floor(playerScore); overlay.classList.remove("hidden"); running=false; return;}
    if(player.hp<=0){running=false; overlayTitle.textContent="YOU LOST"; overlaySub.textContent="Final Score: "+Math.floor(playerScore); overlay.classList.remove("hidden"); return;}

    requestAnimationFrame(loop);
}
