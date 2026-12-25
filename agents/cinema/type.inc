struct Patch {int wall;float xy[8];};
struct Glyph {int line,tint;float x,base;vector<Patch> mesh;};
vector<Glyph> text3[1000];
void loadMesh(){
 for(int i=0;i<1000;i++){
 ifstream input(to_string(i)+".mesh");
 Glyph g;int count;
 while(input>>g.line>>g.tint>>g.x>>g.base>>count){
 g.mesh.resize(count);
 for(auto &p:g.mesh){input>>p.wall;for(auto &a:p.xy)input>>a;}
 text3[i].push_back(g);}}
}
void words(int n,int sceneId){
 int idx=cue[n];if(idx<0)return;
 float vis=powf(alpha[n],.54*entry)*(1-S(29.58,29.94));
 if(vis<=0)return;
 float dist[]={1.15,9.1,3.88,.58,1.05,1.13,4.45,1.48};
 float D=dist[sceneId];if(sceneId==0)D+=8*(1-S(1,2.88))-.996*S(4.18,5.28);
 if(sceneId==1)D-=7*S(8.67,9.62);
 if(sceneId==4)D-=.84*S(19.7,20.8);
 float yaw=.24*motion*sin(1.74*pace*T+.2)+.055, pitch=.185+.045*cos(T*2);
 float unit=D/lens;
 float offsets[]={-24,-65,-20,-98,-34,-40,-3,-32};
 float center=584-24-41*S(5.26,6.39)+45*S(9.47,10.59)-78*S(14.89,16.01)+64*S(18.37,19.49)-6*S(20.37,21.49)+37*S(23.11,24.23)-29*S(27.23,28.35)+17*sin(T*2.2);
 float sway=20*cos(T*1.57);
 int y0=105,y1=1010;
 // Supersample a cropped portion of the same scene depth buffer.
 const int W=2160;
 static vector<float> zd(W*(y1-y0)*2);
 static vector<RGB> colors(W*(y1-y0)*2);
 for(int y=y0;y<y1;y++)for(int x=0;x<w;x++){
 int j=(y-y0)*2*W+2*x;
 float z=depth[y*w+x];
 zd[j]=zd[j+1]=zd[j+W]=zd[j+W+1]=z;
 }
 pixels.swap(colors); depth.swap(zd);w=2160;h=2*(y1-y0);
 for(auto &g:text3[idx]){
 float t=1-vis;
 float ang=yaw+t*(1.07+.2*sin(g.x)),lift=t*(42+32*sin(g.x*.015));
 float u=g.x,yy=139-g.base+lift+6*sin(T*2+u*.005)+u*.022*sin(T*1.23);
 float r=1+.038*cos(T*2.2+g.line*.45);
 V origin=eye+F*(D+unit*(u*sin(yaw)+yy*sin(pitch)+g.line*13+80*t))
   +X*(unit*(sway+u*cos(yaw)*r))+Y*(unit*(960-center+yy*cos(pitch)*r));
 V A=(X*cos(ang)+F*sin(ang))*(unit*r);
 V B=(Y*cos(pitch)+(F*cos(ang)-X*sin(ang))*sin(pitch))*(unit*r);
 V N=A.cross(B).unit()*(-unit*extrude*(g.line==0?24:13));
 auto screen=[&](V P){
 V q=P-eye;float d=q.dot(F);
 return V{1080+2*lens*q.dot(X)/d,2*(960-y0)-2*lens*q.dot(Y)/d,1/d};};
 V c=col(g.tint);
 float shine=powf(max(0.f,cosf(2.4*T-u*.004)),12)*.27;
 auto quad=[&](V a,V b,V c,V d,RGB rgb){triangle(a,b,c,rgb);triangle(a,c,d,rgb);};
 for(auto &p:g.mesh){
 V v[4];
 for(int j=0;j<4;j++)v[j]=origin+A*p.xy[2*j]+B*p.xy[2*j+1];
 if(p.wall){
 float dx=p.xy[2]-p.xy[0],dy=p.xy[3]-p.xy[1];
 float l=.21+.23*fabs(dx)/sqrt(dx*dx+dy*dy+.001);
 quad(screen(v[0]),screen(v[1]),screen(v[1]+N),screen(v[0]+N),color(c*l+V{4,1,11}));
 }else{
 quad(screen(v[0]+N),screen(v[1]+N),screen(v[2]+N),screen(v[3]+N),color(c*.18));
 quad(screen(v[0]),screen(v[1]),screen(v[2]),screen(v[3]),color(c*(1.01+.001*p.xy[1])+V{123,113,114}*shine));}
 }}
 pixels.swap(colors);depth.swap(zd);w=1080;h=1920;
 for(int y=y0;y<y1;y++)for(int x=0;x<w;x++){
 int j=(y-y0)*2*W+2*x,k=y*w+x;
 float z=depth[k];
 V sum={};int hits=0;
 for(int m:{j,j+1,j+W,j+W+1})if(zd[m]>z){sum=sum+val(colors[m]);hits++;}
 if(hits)pixels[k]=color(val(pixels[k])*(1-vis*.25*hits)+sum*(vis*.25));}
}
