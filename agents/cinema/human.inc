void person(float x,float y,float z,int side,int coat){
 bool partner=coat==0xbb5270,platform=coat==0x407396;
 float theta=platform?.42+.48*S(10.5,13.5):side*1.04;
 float sc=platform?1.24:1.52,breath=.018*sin(T*3);
 int hair=partner?0x632f39:0x241c32, hi=partner?0xa44e47:0x45334b,trim=partner?0xffb45b:0xf85634;
 auto part=[&](float u,float v,float a,float sx,float sy,float sz,int c,float shift=0.f){
 float ang=theta+shift,cs=cos(ang),sn=sin(ang);
 V vv[8];if((V{x,y,z+a*sc}-eye).dot(F)<.85)return;
 for(int k=0;k<8;k++){
 float px=u+(k&1?.5:-.5)*sx,py=v+(k&2?.5:-.5)*sy;
 vv[k]=proj({x+sc*(cs*px-sn*py),y+sc*(sn*px+cs*py),z+sc*(a+(k&4?.5f:-.5f)*sz)});}
 auto face=[&](int i,int j,int k,float l){
 RGB C=color(col(c)*l+V{7,5,14});
 triangle(vv[i],vv[i|j],vv[i|j|k],C);triangle(vv[i],vv[i|j|k],vv[i|k],C);};
 for(int k=0;k<2;k++){face(k,2,4,k?.77:.56);face(k*2,1,4,k?.62:.98);face(k*4,1,2,k?1.19:.42);}
 };
 for(int k:{-1,1}){
 float a=k*.128f,b=k*.048f;
 part(a,b,.4,.195,.235,.56,0x24243b);
 part(a,b,.22,.21,.24,.075,0x414055);
 part(a,b-.043,.12,.223,.35,.154,0x422b37);
 part(a,b-.05,.041,.237,.362,.064,0x161526);
 part(a,b-.167,.17,.186,.045,.026,0xe1ae79);
 part(.326*k,0,1+breath,.165,.32,.37,coat);
 part(.324*k,-.046,.8+breath,.16,.227,.21,coat);
 part(.323*k,-.06,.71+breath,.17,.23,.078,0x23283e);
 part(.323*k,-.062,.618+breath,.132,.174,.135,0x472f40);
 part(.164*k,-.19,.79,.155,.045,.15,coat);
 part(.164*k,-.207,.857,.169,.047,.04,0x374061);
 }
 part(0,0,.9,.52,.37,.66+breath,coat);
 part(0,0,.62,.565,.404,.115,coat);
 part(0,-.2,.962,.036,.029,.54,0x302540);
 for(int i=0;i<4;i++)part(0,-.22,.716+i*.119,.026,.022,.033,0xffc377);
 part(0,.222,1.13,.48,.145,.232,0x273149);
 float turn=.23*sin(T*1.8),base=1.526+breath+.018*cos(T*2.2);
 auto head=[&](float u,float v,float a,float sx,float sy,float sz,int c){part(u,v,base+a,sx,sy,sz,c,turn);};
 head(0,0,0,.523,.462,.49,0xffc397);
 head(0,.135,.1,.608,.36,.54,hair);
 head(0,0,.263,.616,.58,.18,hair);
 head(-.03,.016,.367,.482,.475,.066,hi);
 for(int k:{-1,1}){
 head(.277*k,.01,.111,.074,.404,.218,hair);
 head(.27*k,-.049,-.037,.073,.114,.116,0xde8b6a);
 head(.119*k,-.239,.009,.063,.023,fmod(T,3.45)<.12?.013:.086,0x251a32);
 head(.121*k,-.251,.036,.022,.009,.021,0xfff6d1);
 head(.122*k,-.246,.083,.089,.018,.025,0x52313c);
 head(.179*k,-.238,-.054,.084,.018,.034,0xe48570);
 if(partner)head(.263*k,.127,-.135,.116,.332,.671,hair);}
 for(int i=-3;i<=3;i++){
 float l=.07+.155*R(i+23);
 head(i*.081,-.237,.235-l/2,.084,.088,l,i==-2?hi:hair);}
 head(0,-.243,-.119,.089,.026,.018,0x983e42);
 if(!partner){
 head(0,.017,.279,.665,.632,.101,0x19233b);
 head(.038,.021,.379,.59,.529,.109,0x283950);
 head(.056,.041,.456,.416,.4,.055,0x49506a);
 head(.143,-.304,.284,.11,.023,.073,0xffbc67);}
 part(0,0,1.272+breath,.623,.51,.145,trim);
 part(0,-.045,1.215+breath,.603,.486,.055,partner?0xd87f3b:0xba2c32);
 for(int i=0;i<15;i++){
 float v=i/14.f;
 part(-.18-.69*v,.195+.11*v,1.231-.12*v+(.04+.073*v)*sin(T*4.9-5*v),.081,.103,.115,i==12?0xffbb76:trim);}
}
