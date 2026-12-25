// CPU rasterizer for axis-aligned voxel instances. Positive depth faces forward.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
using namespace std;
struct Vec {
    float x,y,z;
    Vec operator-(Vec b)const{return {x-b.x,y-b.y,z-b.z};}
    Vec operator+(Vec b)const{return {x+b.x,y+b.y,z+b.z};}
    Vec operator*(float s)const{return {x*s,y*s,z*s};}
    float dot(Vec b)const{return x*b.x+y*b.y+z*b.z;}
    Vec cross(Vec b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    Vec unit()const{return *this*(1/sqrtf(dot(*this)));}
};
struct Block {Vec center, size, rgb;};
struct RGB {uint8_t r,g,b;};
RGB color(Vec v){
    auto byte=[](float x){return uint8_t(clamp(x,0.f,255.f));};
    return {byte(v.x),byte(v.y),byte(v.z)};
}
int w,h;
vector<RGB> pixels;
vector<float> depth;
void triangle(Vec a,Vec b,Vec c,RGB rgb){
    int x0=max(0,int(floor(min({a.x,b.x,c.x})))),x1=min(w-1,int(ceil(max({a.x,b.x,c.x}))));
    int y0=max(0,int(floor(min({a.y,b.y,c.y})))),y1=min(h-1,int(ceil(max({a.y,b.y,c.y}))));
    if(x0>x1||y0>y1)return;
    Vec u=b-a,v=c-a;
    float det=u.x*v.y-u.y*v.x;
    if(fabs(det)<1e-6f)return;
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){
        float dx=x+.5f-a.x,dy=y+.5f-a.y;
        float s=(dx*v.y-dy*v.x)/det,t=(dy*u.x-dx*u.y)/det;
        if(s<-.00001f||t<-.00001f||s+t>1.00001f)continue;
        float z=a.z+u.z*s+v.z*t;
        int i=y*w+x;
        if(z>depth[i]){depth[i]=z;pixels[i]=rgb;}
    }
}
#include <fstream>
#include <cstdlib>
using V=Vec;
float T;
float sat(float a){return clamp(a,0.f,1.f);}
float sm(float a){a=sat(a);return a*a*(3-2*a);}
float S(float a,float b){return sm((T-a)/(b-a));}
float R(int i){uint32_t n=i*2654435761u;n^=n>>16;n*=0x7feb352du;n^=n>>15;return (n&65535)/65535.f;}
V mix(V a,V b,float u){return a+(b-a)*u;}
V col(int c){return V{float(c>>16&255),float(c>>8&255),float(c&255)};}
V eye,F,X,Y,fog;float lens,haze;
vector<Block> forest;
void rect(int x,int y,int a,int b, V c){
 for(int j=max(0,y);j<min(h,y+b);j++)for(int i=max(0,x);i<min(w,x+a);i++)pixels[j*w+i]=color(c);
}
V val(RGB p){return {float(p.r),float(p.g),float(p.b)};}
void glow(int x,int y,int rad,V c){
 for(int j=max(y-rad,0);j<min(h,y+rad);j++)for(int i=max(0,x-rad);i<min(w,x+rad);i++){
 float d=((i-x)*(i-x)+(j-y)*(j-y))/float(rad*rad);if(d>=1)continue;
 auto &p=pixels[j*w+i];p=color(val(p)+c*((1-d)*(1-d)/(1+12*d)));}}
void camera(V e,V target,int top,int mid,int bottom,float hz=56,float l=.78){
 eye=e;F=(target-e).unit();X=F.cross({0,0,1}).unit();Y=X.cross(F);fog=col(bottom);haze=hz;lens=h*l;
 fill(depth.begin(),depth.end(),0);
 for(int y=0;y<h;y++){
 float a=y/float(h);V c=a<.44?mix(col(top),col(mid),a/.44):mix(col(mid),fog,sat((a-.44)/.25));
 fill_n(pixels.begin()+y*w,w,color(c));}
 for(int i=0;i<200;i++){int s=1+R(i)*3;rect(R(i+1000)*w,R(i+300)*h*.43,s,s,col(0xffe2cb)*(.5+.4*sin(T*1.4+i)));}
}
V proj(V p){V q=p-eye;float z=q.dot(F);return {w*.5f+lens*q.dot(X)/z,h*.5f-lens*q.dot(Y)/z,1/z};}
void light(V pos,float r,V c){V p=proj(pos);if(p.z>0&&p.z<3)glow(p.x,p.y,min(680,int(lens*r*p.z)),c);}
void box(float x,float y,float z,float a,float b,float c,int hex,float lum=1){
 V P={x,y,z},p=P-eye,s={a*.5f,b*.5f,c*.5f};
 float d=p.dot(F),r=(a+b+c)*.5f;
 if(d+r<.025||abs(p.dot(X))>d*.46+r*1.6||abs(p.dot(Y))>d*.8+r*2)return;
 V v[8];for(int k=0;k<8;k++){
 V q=P+V{k&1?s.x:-s.x,k&2?s.y:-s.y,k&4?s.z:-s.z};
 if((q-eye).dot(F)<.02)return;v[k]=proj(q);}
 float f=sm((d-6)/haze)*.92;
 auto face=[&](int i,int j,int k,float m){
 V C=col(hex)*(m*lum);
 RGB rgb=color(mix(C,fog,f));
 triangle(v[i],v[i|j],v[i|j|k],rgb);triangle(v[i],v[i|j|k],v[i|k],rgb);};
 if(abs(p.x)>s.x)face(p.x<0?1:0,2,4,p.x<0?.69:.52);
 if(abs(p.y)>s.y)face(p.y<0?2:0,1,4,.86);
 if(abs(p.z)>s.z)face(p.z<0?4:0,1,2,p.z<0?1.13:.4);
}
void pine(float x,float y,float z,float s,int c=0x234354){
 box(x,y,z+s*.35,.12*s,.12*s,s*.7,0x51374a);
 for(int i=0;i<5;i++)box(x,y,z+s*(.36+.145*i)+.023*sin(T*2+x)*i,y*0+s*(.58-.11*i),s*(.58-.11*i),s*.19,c,.74+i*.09);}
#include "human.inc"
void mug(float x,float z,int side,float s=1,bool night=false){
 int porcelain=night?0x779bd3:0xffdfad;
 for(int i=-10;i<=10;i++){
 float u=i/10.f,b=s*sqrtf(1.07-u*u);
 box(x+u*s,0,z+.76*s,.102*s,b*2,1.46*s,porcelain,.78+.21*u);
 box(x+u*s,0,z+1.5*s,.101*s,b*1.74,.04*s,0x321525,.85+.18*sin(i+T*2));
 box(x+u*s,0,z+.15*s,.103*s,b*2.3,.09*s,porcelain);}
 for(float v:{.52f,1.23f})box(x+side*s*1.23,0,z+v*s,.6*s,.21*s,.16*s,porcelain);
 box(x+side*1.51*s,0,z+.87*s,.17*s,.21*s,.83*s,porcelain);
 for(int i=0;i<38;i++){
 float t=fmodf(i/38.f+T*.43,1.f),q=.078*s*(1-t);
 box(x+s*(.16*sin(9*t-T*2)+.19*sin(3*i)),s*.1*cos(i),z+(1.6+1.75*t)*s,q,q,q*1.6,0xffead6,1-t*.53);}
}
void cafe(float t,bool night=false){
 float a=sm(t/4.22),b=sm((t-3.81)/2.03);
 V e=mix({1.6,-21,6.25},{-.78,-4,3.75},a);
 V at=mix({0,0,4.1},{-.35,0,2.12},a);
 e=mix(e,{-.86,-.12,2.21},b);at=mix(at,{-.86,0,2},b);
 if(night){float q=S(19.49,21.5);e=mix({-.5,-4,3.6},{.6,4.3,5.1},q);at=mix({0,0,2.2},{0,10,5.2},q);}
 camera(e,at,night?0x050e2a:0x1b1334,night?0x19305e:0xc0636e,night?0x40769c:0xffb263,53);
 if(!night){
 glow(815,238,350,{126,54,14});rect(757,180,116,116,col(0xffdf94));
 for(auto &m:forest){V p=m.center,s=m.size;box(p.x,p.y-4,p.z-3,s.x,s.y,s.z,0x46334b,.6+m.rgb.y);}
 for(int i=0;i<40;i++)pine((i%2?1:-1)*(5+R(i)*7),R(i+4)*20-7,0,3+6*R(i+7));
 for(int j=0;j<88;j++)for(int i=-4;i<5;i++)box(i*2,-6-j*.19,-.4+.03*sin(j*.3+T+i),2,.2,.15,R(i*200+j)>.87?0xf69371:0x414265,.74+.22*sin(i+j*.36+T));}
 for(int j=-16;j<17;j++)box(0,j*.4,-.18,12,.39,.34,0x59303a,.7+R(j)*.4);
 for(int k:{-1,1}){
 for(int i=0;i<16;i++)box(k*4, -4.5, .18+i*.36,3.8,.47,.35,0x864337,.63+.35*R(i));
 for(int i=0;i<18;i++)box(k*5.6,0,.2+i*.33,.42,9,.32,0x703333);
 box(k*2.16,-4.5,3.2,.2,.38,6.4,0x381d31);
 box(k*3.8,-4.76,3,2.43,.12,2.76,0xffaf45,1.38);
 for(int j=-1;j<=1;j++)box(k*3.8+j*1.2,-4.86,3,.13,.12,3,0x392335);
 box(k*3.8,-4.86,3,2.6,.12,.12,0x392335);
 for(int i=0;i<10;i++)box(k*(5.8-.59*i),0,5.95+.36*i,.76,11,.48,0x49223a,.78+R(i)*.34);
 box(k*2.6,1.7,3.8,.06,.06,5,0x482a35);
 box(k*2.6,1.7,4.3,.88,.88,.44,0xffb44c);box(k*2.6,1.7,4,.44,.44,.25,0xffdf83,1.5);}
 for(int i=0;i<6;i++)box(0,-4.5,.16+i*.32,4.25,.36,.31,0x704038);
 box(0,-4.5,5.72,11,.45,.48,0x351f32);
 for(int i=-5;i<=5;i++){if(night&&i==1)continue;box(i,4.6,3,.11,.12,6,0x221835);box(0,4.6,1.5+i,11,.12,.06,0x251c33);}
 for(int i=-7;i<=7;i++)box(i*.39,0,1.12,.38,2.85,.16,night?0x344564:0xa45d40,.9+.08*cos(i*73));
 box(0,0,.5,.43,.4,1,0x472137);
 for(int i=-2;i<=2;i++)box(1+i*.24,1.84,1.35,.19,.18,2.7,0x513045);
 box(1,1.84,2.65,1.4,.25,.19,0x58353e);
 mug(-.86,1.2,-1,.57,night);if(!night)mug(.93,1.2,1,.57);
 for(int k:{-1,1})light({k*2.6f,1.7,4},2.1,{130,64,12});
}
void islands(){
 float a=S(5.65,9.88),d=S(8.65,10.32);
 camera(mix({-1.8f+3.6f*a,-16-5*a,4.4f+2*a},{.5,-2,-5},d),{0,0,3-11*d},0x131536,0x8c547f,0xffae82);
 for(int i=0;i<80;i++)box(45*R(i)-22,10+20*R(i+4),-8+19*R(i+7),2+6*R(i),1,.27,0xbd8299);
 for(int k:{-1,1}){
 float x=k*(3.93+1.73*a),z=.18*sin(T*2+k);
 for(int i=-4;i<=4;i++)for(int j=-4;j<=4;j++){
 float r=sqrt(i*i+j*j);if(r>4.2)continue;
 float l=(4.6-r)*.91+R(7*i+j);
 box(x+i*.65,j*.65,z-l/2,.66,.66,l,0x66415b,.68+R(i+j*4)*.42);
 box(x+i*.65,j*.65,z,.67,.67,.26,0x68a295,.8+.24*R(i+j));}
 pine(x+k*.5,1,z,3.8);pine(x+k*1.4,.3,z,2.4);person(x-1.5*k,-.45,z+.14,-k,k==1?0xbb5270:0x4583a5);}
 for(int i=-5;i<=5;i++){
 float u=max(0.f,T-8.46f-.18f*abs(i)),x=i*(.31+.30*a);
 box(x,0,.12-3.4*u*u,.32,1.22,.21,0xbb7952);
 for(int k:{-1,1})box(x,k*.57,.47-4*u*u,.09,.09,.75,0x69414a);}
}
void city(float scale=1){
 for(int i=-7;i<=7;i++)for(int j=0;j<4;j++){
 float x=i*3.5,y=13+j*6,ht=3+R(72*i+j)*10+j*1.9;
 box(x,y,ht/2-1,3,3,ht+2,0x172244,.74+R(i)*.36);
 for(int q=0;q<int(ht);q++)for(int k=-1;k<=1;k++)if(R(i*99+j*23+q*7+k)>.48)box(x+k*.78,y-1.53,q+.45,.42,.05,.52,R(i+q)>.53?0xffb971:0x60b6e4);}
}
void station(){
 float a=S(9.65,15.32)*3.14159f,d=S(14.1,15.66);float rad=7.6-2.72*sin(a);
 camera({-rad*cosf(a),-rad*sinf(a)-.15f,2.45f-1.83f*d},{0,0,1.94f-1.82f*d},0x09122b,0x26345e,0x875978,44);
 city();
 for(int u=-6;u<=6;u++)for(int v=-5;v<5;v++)box(u*8,v*8,-1.25,8,8,.6,0x15243f);
 for(int i=-32;i<=32;i++){
 box(i,0,-.24,.995,5,.46,0x424863,.82+.24*R(i));box(i,2.1,0,.98,.26,.04,0xffb35e);
 box(i,4,-.27,.3,3,.18,0x402a36);
 for(int k:{-1,1})box(i,4+k*.86,-.1,1,.12,.18,0x8191ae);}
 for(int j=0;j<12;j++)box(.01*j,-.017*j,-.008+j*.0004,1.41-.075*j,.81-.047*j,.008,0x31334b,1-.047*j);
 person(0,0,0,1,0x407396);
 float travel=-13+3.2*(T-10)+.35*(T-10)*(T-10);
 for(int j=0;j<5;j++){
 float x=travel+7.2*j;
 box(x,4.4,1.53,7,2.88,3,0x577097);
 box(x,4.4,1,7.03,2.95,.27,0xd25450);
 box(x,4.4,3.06,6.93,2.6,.23,0x324263);
 for(int i=-2;i<3;i++)box(x+i*1.34,2.94,2.09,1.08,.08,1.16,0xffc680,1.23);
 for(int k:{-1,1}){box(x-3.52,4.4+k*.67,2,.1,1,1.2,0xffc073);box(x-3.56,4.4+k*.8,.8,.1,.29,.3,0xff2211,2);}}
 for(int i:{-9,-3,4,10,16}){
 box(i,1.65,2.2,.11,.11,4.4,0x1c1c38);
 box(i,1.65,4.38,.55,.5,.34,0xffdc90,1.4);light({float(i),1.65,4.38},2,{170,94,40});}
 if(T>14.5){
 float drop=1-S(14.58,15.36);
 glow(540,1190-510*drop,110,{45,66,92});
 rect(524,1160-510*drop,32,55,{189,213,249});
 rect(532,1142-510*drop,16,24,{220,236,255});
 }
 for(int i=0;i<650;i++){
 float y=fmodf(R(i)*h+T*(1500+R(i+4)*1500),h);
 int x=fmodf(R(i+88)*w+T*95,w);rect(x,y,1,12+20*R(i),{130,151,187});}
}
void ripple(float a){
 for(int i=0;i<360;i++){
 float u=i*.0174533,r=.035+a*1.5;
 box(r*cos(u),r*sin(u),1.53,.028,.028,.019,0xffbc83,1-a*.77);}
}
void coffee(){
 float u=S(15.45,18.95);
 camera({.3f*sinf(T*2.f),-.47f-2.1f*u,3.22f+.5f*u},{0,0,1.8},0x181024,0x573146,0xb96b59);
 for(int i=-24;i<=24;i++)box(i*.22,0,-.15,.219,12,.29,0x94482c,.65+.21*R(i));
 mug(0,0,1);
 for(int i=0;i<3;i++){
 float dt=T-16.17f-i*.88f,x=.36*cos(i*3.2),y=.35*sin(i*3.2);
 if(dt<-.95)continue;float edge=.18*sm((dt+.95)/.28);if(dt<0)box(x,y,1.55-1.22*dt,edge,edge,edge,0xfff2d2);
 else if(dt<.83){
 ripple(dt);
 for(int j=0;j<120;j++){
 float r=dt*(.24+R(j)*.87),s=.044*(1-dt);
 box(x+r*cos(j),y+r*sin(j),1.55+dt*(1+R(j+6)*3)-3.3*dt*dt,s,s,s,j%2?0xffb558:0xffefd2,1.32);}}}
 if(T<16.2)ripple(T-15.45);
}
void flight(){
 float a=S(20.52,23.89),b=S(22.34,23.7);
 camera(mix({.6,4.3,5.1},{-.5,10,10},a),mix({0,10,5.2},{0,16,10},a),0x040820,0x153763,0x756489);
 city();
 float x=.51*sin(T*2.6),z=4.9+a*4.85,y=7.8+4.1*a;
 box(x,y,z,.22,.64,.21,0xf9d8ad);
 box(x,y+.4,z+.09,.15,.34,.16,0xffc177);
 for(int k:{-1,1})for(int i=1;i<=7;i++)
 box(x+k*.102*i,y-.027*i,z+.061*i*sin(T*11)-.007*i*i,.12,.32-.023*i,.08,0x98bce4);
 box(0,11.43,10.06,.6,.08,.8,0xffdc91,1.1+b);
 light({0,11.37,10.06},.5+4*b*b,{420*b,247*b,151*b});
}
void heart(){
 float b=S(23.67,27.48),d=S(27.11,28.15),pulse=1+.125*(1-b)*powf(max(0.f,sinf((T-23.7)*10)),5);
 camera({1.55f*cosf((T-23.67f)*.87f),-8.6f+.85f*b,1.4f},{0,0,1.35},0x02091c,0x081630,0x17284b);
 glow(540,1140,530,mix({137,6,32},{13,106,162},b));
 for(int i=-11;i<=11;i++)for(int j=-11;j<=11;j++){
 float x=i*.113,z=j*.113,v=x*x+z*z-1;
 if(v*v*v-x*x*z*z*z>0)continue;
 int id=i*74+j;
 float f=sm((b*2.8-1.38-x+.27*z+R(id)*.24)*4);
 for(int k=-1;k<=1;k++){
 float q=.145*pulse,r=d*(1+R(id+4*k)*5),s=q*(1-.9*d);
 box(i*q+sin(id)*r,k*q-r*R(id+3),j*q-.04+r*cos(id),s,s,s,f>.5?(R(id)>.53?0xb5f4ff:0x54b9f0):0xff204b,.76+R(id+k)*.46);}}
 for(int i=0;i<380;i++)box(R(i)*10-5,R(i+20)*10-5,7-fmodf(T*.65+R(i+90)*13,13),.023,.023,.023,0xc9f5ff);
}
struct RGBA{unsigned char r,g,b,a;};
int cue[900];float alpha[900];
void scene(int id){
 switch(id){
 case 0:cafe(T);if(T>5.02){float dark=S(5.02,5.56);for(auto &p:pixels)p=color(mix(val(p),{31,11,23},dark));}break;
 case 1:islands();break;
 case 2:station();break;
 case 3:coffee();break;
 case 4:cafe(T,true);break;
 case 5:flight();break;
 case 6:heart();break;
 case 7:{float hold=T;float t=4*(1-S(28.17,29.965));T-=29.966667f;cafe(t);T=hold;}break;}
}
void bloom(){
 const int W=90,H=160;
 V g[H][W]={},tmp[H][W];
 for(int y=0;y<h;y+=3)for(int x=0;x<w;x+=3){
 V c=val(pixels[y*w+x]);auto &p=g[y/12][x/12];
 p=p+c*(sat((max({c.x,c.y,c.z})-151)/98)/16);}
 for(int j=0;j<3;j++){
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
 V v={};for(int i=-3;i<=3;i++)v=v+g[y][clamp(x+i,0,W-1)];tmp[y][x]=v*(1.f/7);}
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
 V v={};for(int i=-3;i<=3;i++)v=v+tmp[clamp(y+i,0,H-1)][x];g[y][x]=v*(1.f/7);}}
 for(int y=0;y<h;y++){
 V row[W+1];for(int x=0;x<W;x++)row[x]=mix(g[y/12][x],g[min(y/12+1,H-1)][x],(y%12)/12.f)*.24;row[W]=row[W-1];
 for(int x=0;x<w;x++){
 auto &p=pixels[y*w+x];p=color(val(p)+mix(row[x/12],row[x/12+1],(x%12)/12.f));}}
}
float brightness=1,pace=1,extrude=1,entry=1,chapter=-1,tint=0,motion=1,transition=.56,grade=1;
#include "type.inc"
void draw(int n){
 T=n/30.f;
 float times[]={5.83,10.03,15.45,18.93,20.93,23.67,27.79};
 int i=0;while(i<7&&T>times[i]+transition)i++;
 float blend=i<7?S(times[i]-transition,times[i]+transition):0;
 auto shot=[&](int id){
 scene(id);
 for(int y=0;y<h;y++){
 float strip=sm(1-abs(y-552)/442.f);
 for(int x=0;x<w;x++){
 auto &p=pixels[y*w+x];V c=val(p)*(1-.5*strip);
 if(T>15.45&&T<19.4){float v=S(15.45,18.65)*(1-S(18.8,19.4));c.x*=1-.5*v;c.z+=v*47;}
 if(tint==1){c.x*=.83;c.z*=1.19;}if(tint==2){c.x*=1.15;c.z*=.81;}if(tint==3){c.x*=1.13;c.y*=.85;}
 p=color(c*(brightness*(chapter==id?1.14f:1.f)));}}
 words(n,id);};
 shot(i);
 if(blend>0){
 auto first=pixels;shot(i+1);
 float f=4*blend*(1-blend);
 V veil=i==0||i==1?V{12,6,21}:i==2?V{91,49,53}:i==4?V{14,26,55}:i==5?V{255,193,118}:V{207,220,239};
 for(int y=0;y<h;y++)for(int x=0;x<w;x++){
 int j=y*w+x;float r=(x-540)*(x-540)/1300000.f+(y-960)*(y-960)/1300000.f;
 float u=sm(sat(blend+(.26-r)*f*.57+.14*f*(y/1920.f-.5)));
 float power=.049*f*f*sm((abs(y-555)-225)/370.f);
 int x2=540+int((x-540)*(1-power)),y2=960+int((y-960)*(1-power));
 int jj=y2*w+x2;
 V prev=mix(val(first[j]),val(first[jj]),power*5);
 V next=mix(val(pixels[j]),val(pixels[jj]),power*5);
 pixels[j]=color(mix(mix(prev,next,u),veil,f*f*(i==4?.06:i==0?.44:i==5?.27:.21)));}
 }
 float dust=S(27.1,27.88)*(1-S(28.1,29.25));
 if(dust>0)for(int j=0;j<2500;j++){
 float a=R(j)*6.28,r=R(j+254)*1700*dust;
 int s=2+R(j+300)*8*dust;
 rect(540+r*cos(a),1110+r*sin(a)-(T-27.1)*340,s,s,col(0xe5faff)*(.75+.25*R(j)));}
 if(T<5.6||T>28.7)for(int j=0;j<100;j++){
 float t=T>28?T-29.96667:T;
 int s=1+R(j+71)*5;rect(540+480*sin(j+t*.17),940+900*cos(57*j+t*.29),s,s,col(0xffcc78));}
 for(int y=0;y<h;y++){
 float m=(y-960)/960.f,shade=.99-.2*grade*m*m;
 float strip=sm(1-abs(y-598)/365.f);
 for(int x=0;x<w;x++){
 auto &p=pixels[y*w+x];float k=(x-540)/540.f;
 V c=val(p)*(shade-.15*k*k);
 p=color(c);}}
 bloom();
}
int main(int argc,char **argv){
 w=1080;h=1920;pixels.resize(w*h);depth.resize(w*h);
 ifstream ctrl("controls");if(ctrl)ctrl>>brightness>>pace>>extrude>>entry>>chapter>>tint>>motion>>transition>>grade;
 ifstream ts("times");for(int i=0;i<900;i++)ts>>cue[i]>>alpha[i];
 loadMesh();
 ifstream in("forest");Block m;while(in>>m.center.x>>m.center.y>>m.center.z>>m.size.x>>m.size.y>>m.size.z>>m.rgb.x>>m.rgb.y>>m.rgb.z)forest.push_back(m);
 if(argc!=4||atoi(argv[1])<0||atoi(argv[2])>900||atoi(argv[3])<=0)return 2;for(int n=atoi(argv[1]);n<atoi(argv[2]);n+=atoi(argv[3])){draw(n);fwrite(pixels.data(),3,w*h,stdout);}
}
