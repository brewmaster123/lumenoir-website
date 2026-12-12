/**
 * One full-screen triangle that paints the whole sky: ink, sparse stars, the Lumenoir moon and the amber star.
 * All positions arrive in device pixels, y down, so the DOM and the sky share one coordinate system.
 */
export const vertex = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

export const fragment = `
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform vec3 uMoon;      // centre x, centre y, radius
uniform vec3 uLight;     // direction to the light, y up, unit length
uniform float uLit;      // strength of the light on the moon
uniform vec3 uStar;      // centre x, centre y, radius
uniform float uStarLit;
uniform float uDrift;    // scroll parallax of the stars
uniform vec4 uSignal;    // first angle, step, how many are lit, strength
uniform vec4 uMeteor;    // head x, head y, length of the tail, strength
uniform sampler2D uRelief;
uniform sampler2D uDisc;

float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}

vec3 stars(vec2 px,float cell,float rare,float gain){
  vec2 g=px/cell,i=floor(g);float h=hash(i+cell);
  if(h>rare)return vec3(0.);
  vec2 o=vec2(hash(i+3.1),hash(i+7.7))*.7+.15;
  float d=length((g-i-o)*cell);
  float m=h/rare;
  float breathe=.82+.18*sin(uTime*(.35+m*.5)+m*40.);
  float s=exp(-d*d*(1.5-m*.75))*(.25+m*m)*breathe*gain;
  return mix(vec3(.72,.78,1.),vec3(1.,.86,.68),hash(i+1.7))*s;
}

// the app's night-light: ember, amber, pale gold
vec3 lamp(float x){
  vec3 c=mix(vec3(.0),vec3(.36,.105,.022),smoothstep(0.,.16,x));
  c=mix(c,vec3(.93,.42,.105),smoothstep(.10,.50,x));
  c=mix(c,vec3(1.18,.74,.31),smoothstep(.42,.86,x));
  return mix(c,vec3(1.35,1.08,.70),smoothstep(.82,1.35,x));
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 uv=px/uRes;
  vec2 q=(px-uMoon.xy)/uMoon.z; q.y=-q.y;      // moon space, y up
  float r=length(q);
  float edge=1.2/uMoon.z;

  // ink: a blue that is almost not there
  vec3 col=mix(vec3(.0007,.0014,.0070),vec3(.0002,.0006,.0038),smoothstep(0.,1.,uv.y));
  col+=vec3(.0012,.0021,.0090)*exp(-2.2*length((uv-vec2(.34,.40))*vec2(1.1,1.)));

  float outside=smoothstep(1.-edge,1.+edge,r);

  if(outside>0.){
    vec2 sp=px/uDpr;
    vec3 st=stars(sp+vec2(0.,uDrift*.10),46.,.12,.5)+stars(sp+vec2(0.,uDrift*.22),118.,.17,1.0);
    vec2 sd=(px-uStar.xy)/uStar.z; float sr=length(sd);
    st*=1.-.9*uStarLit*exp(-sr*.10);
    // light spilling past the lit limb
    vec2 dir=q/max(r,1e-4);
    float lit=max(dot(dir,normalize(uLight.xy+1e-5)),0.);
    float away=r-1.;
    vec3 halo=vec3(1.,.46,.15)*(.22*exp(-away*18.)+.034*exp(-away*6.)+.0030*exp(-away*1.6))*pow(lit,1.5)*uLit;
    col+=(st+halo)*outside;
    // the amber star itself
    if(uStarLit>.001){
      float disc=1.-smoothstep(.94,1.02,sr);
      float a=atan(sd.y,sd.x);
      // the star of the watch app; two copies of its plasma turn against each other
      float c1=cos(uTime*.045),s1=sin(uTime*.045);
      vec3 fire=mix(texture2D(uDisc,mat2(c1,s1,-s1,c1)*sd*.49+.5).rgb,texture2D(uDisc,mat2(c1,-s1,s1,c1)*sd*.49+.5).rgb,.5+.5*sin(uTime*.14));
      vec3 s=fire*fire*vec3(1.35,.94,.66)*disc*1.1;
      float ray=.85+.15*vnoise(vec2(a*5.,uTime*.12));
      s+=vec3(1.,.52,.18)*(.80*exp(-max(sr-1.,0.)*2.6)+.15*exp(-max(sr-1.,0.)*.62)*ray+.022*exp(-max(sr-1.,0.)*.16))*(1.-disc);
      col+=s*uStarLit*outside;
    }
  }

  if(r<1.+edge){
    vec2 b=q/max(1.,r+1e-5)*min(r,.9995);
    float z=sqrt(max(1.-dot(b,b),1e-4));
    vec3 P=vec3(b,z);
    vec4 t=texture2D(uRelief,b*vec2(.5,-.5)+.5);
    vec2 d=(t.xy-.50196)*2.2;
    // finer ground, only once the camera is close enough to need it
    float near=smoothstep(500.,1800.,uMoon.z/uDpr);
    if(near>0.){
      vec2 m=b*190.;
      float n0=vnoise(m)+.5*vnoise(m*2.3),e=.12;
      d+=near*z*.26*vec2(n0-vnoise(m+vec2(e,0.))-.5*vnoise((m+vec2(e,0.))*2.3),n0-vnoise(m+vec2(0.,e))-.5*vnoise((m+vec2(0.,e))*2.3));
    }
    vec2 nxy=b+d;
    vec3 n=normalize(vec3(nxy,sqrt(max(1.-dot(nxy,nxy),.0004))));
    float ground=dot(P,uLight);
    float l=max(dot(n,uLight),0.)*smoothstep(-.10,.16,ground);
    float alb=t.z;
    float x=l*(.40+alb*1.25);
    vec3 m=lamp(x*1.22*uLit);
    // the logo's dark side: faint lavender ground, a hairline of cold light
    float rim=pow(1.-z,3.2);
    float shade=1.-smoothstep(-.25,.35,ground);
    m+=vec3(.0040,.0046,.0130)*(.35+alb)*(.35+.65*max(dot(n,normalize(vec3(.5,.35,.8))),0.))*shade;
    m+=vec3(.13,.125,.27)*rim*shade*smoothstep(-.9,.9,dot(normalize(q+1e-5),normalize(vec2(.9,.35))))*.55;
    // the star's fire catching the limb
    if(uStarLit>.001){
      float sd=length(px-uStar.xy)/uMoon.z;
      m+=vec3(1.,.46,.14)*uStarLit*(.9*exp(-sd*9.)*pow(1.-z,1.2)+.10*exp(-sd*2.6)*rim);
    }
    col=mix(m,col,outside);
  }

  // a meteor: a bright head and a tail that thins away behind it
  if(uMeteor.w>.001){
    vec2 back=normalize(vec2(-.822,-.569));
    vec2 pm=px-uMeteor.xy;
    float along=clamp(dot(pm,back),0.,max(uMeteor.z,1.));
    float dist=length(pm-back*along)/uDpr;
    float fade=1.-along/max(uMeteor.z,1.);
    col+=vec3(.86,.9,1.)*uMeteor.w*outside*(fade*fade*exp(-dist*dist*1.1)+.5*exp(-dot(pm,pm)/(uDpr*uDpr*9.)));
  }

  // signals: small lights along the limb, one per interval
  if(uSignal.w>.001){
    for(int i=0;i<9;i++){
      float f=float(i);
      float a=uSignal.x+uSignal.y*f;
      vec2 c=uMoon.xy+uMoon.z*vec2(cos(a),-sin(a));
      float on=clamp(uSignal.z-f,0.,1.);
      float dd=length(px-c)/uDpr;
      float w=(dd-on*34.)/5.;
      float ring=exp(-w*w)*(1.-on)*on*1.6;
      col+=vec3(1.,.60,.26)*uSignal.w*(on*(2.6*exp(-dd*dd/7.)+.55*exp(-dd/11.)+.06*exp(-dd/46.))+ring*.6);
    }
  }

  col=col/(1.+max(col-.72,0.)*.55);
  col=pow(max(col,0.),vec3(1./2.2));
  col+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)/210.;   // grain, also hides banding
  gl_FragColor=vec4(col,1.);
}`;
