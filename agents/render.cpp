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
int main(){
    int n;
    if(scanf("%d%d%d",&w,&h,&n)!=3||w<1||w>2160||h<1||h>3840||n<1||n>100000)return 1;
    vector<Block> blocks(n);
    for(auto& b:blocks){
        auto& p=b.center;auto& s=b.size;auto& c=b.rgb;
        if(scanf("%f%f%f%f%f%f%f%f%f",&p.x,&p.y,&p.z,&s.x,&s.y,&s.z,&c.x,&c.y,&c.z)!=9)return 2;
    }
    pixels.resize(w*h);depth.resize(w*h);
    Vec eye,target;float warmth;
    while(scanf("%f%f%f%f%f%f%f",&eye.x,&eye.y,&eye.z,&target.x,&target.y,&target.z,&warmth)==7){
        fill(depth.begin(),depth.end(),0);
        Vec forward=(target-eye).unit(),right=forward.cross({0,0,1}).unit(),up=right.cross(forward);
        Vec horizon={220+22*warmth,143-8*warmth,142-36*warmth};
        for(int y=0;y<h;y++){
            float t=min(1.f,1.96f*y/h);
            Vec sky=Vec{16,20,51}+(horizon-Vec{16,20,51})*(t*t*t);
            for(int x=0;x<w;x++){
                float r=max(abs(float(x)/w-.74f),abs(float(y)/h-.145f)*h/w);
                pixels[y*w+x]=color(r<.04f?Vec{255,218,164}:sky+Vec{79,32,16}*expf(-r*14));
            }
        }
        for(auto b:blocks){
            Vec p=b.center-eye,s=b.size*.5f;
            float d=p.dot(forward),radius=s.x+s.y+s.z;
            if(d+radius<.1f||abs(p.dot(right))>d*.34f+radius*1.4f||abs(p.dot(up))>d*.60f+radius*2)continue;
            Vec v[8];bool behind=false;
            for(int k=0;k<8;k++){
                Vec q=p+Vec{k&1?s.x:-s.x,k&2?s.y:-s.y,k&4?s.z:-s.z};
                float z=q.dot(forward);
                if(z<.05f){behind=true;break;}
                v[k]={w*.5f+h*.87f*q.dot(right)/z,h*.5f-h*.87f*q.dot(up)/z,1/z};
            }
            if(behind)continue;
            float fog=clamp((d-15)/85,0.f,.74f);
            auto face=[&](int i,int a,int j,float light){
                Vec c=b.rgb*(light*255);
                c.x*=1+.14f*warmth;c.z*=1.09f-.14f*warmth;
                RGB rgb=color(c*(1-fog)+horizon*fog);
                triangle(v[i],v[i|a],v[i|a|j],rgb);
                triangle(v[i],v[i|a|j],v[i|j],rgb);
            };
            if(abs(p.x)>s.x)face(p.x<0?1:0,2,4,.67f);
            if(abs(p.y)>s.y)face(p.y<0?2:0,1,4,.82f);
            if(abs(p.z)>s.z)face(p.z<0?4:0,1,2,p.z<0?1.12f:.55f);
        }
        if(fwrite(pixels.data(),sizeof(RGB),pixels.size(),stdout)!=pixels.size())return 3;
    }
}
