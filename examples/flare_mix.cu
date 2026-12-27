// FP32, NCHW. All supported shapes come from the static open film model.
// Independent samples. No shared persistent device state.
#include <cuda_runtime.h>
#include <cmath>

template<int H, int W, bool Up>
__global__ void halo(const float* __restrict__ x, const float* __restrict__ m,
                     float* __restrict__ y, int count, int channels) {
    constexpr int S=Up?2:1, OH=H*S+2, OW=W*S+2;
    int k=blockIdx.x*blockDim.x+threadIdx.x;
    if (k>=count) return;
    int bc=k/(OH*OW), rem=k%(OH*OW);
    int row=max(0,min(H-1,(rem/OW-1)/S)), col=max(0,min(W-1,(rem%OW-1)/S));
    float v=x[bc*H*W+row*W+col];
    if constexpr(!Up) {
        int z=bc+(bc/channels)*channels;
        v=__fadd_rn(__fmul_rn(v,__fadd_rn(1.f,m[z])),m[z+channels]);
        v=__fdiv_rn(v,__fadd_rn(1.f,expf(-v)));
    }
    y[k]=v;
}

template<bool Up> int launch(cudaStream_t stream, const float* x,const float* m,
                            float* y,int b,int c,int h,int w) {
    int s=Up?2:1;
    int n=b*c*(s*h+2)*(s*w+2);
    if(w!=4*h) return -1;
    #define CALL(H) case H: halo<H,4*H,Up><<<(n+255)/256,256,0,stream>>>(x,m,y,n,c);break
    switch(h){ CALL(2); CALL(4); CALL(8); CALL(16); CALL(32); default:return -2; }
    #undef CALL
    return int(cudaGetLastError());
}
extern "C" int apply_halo(cudaStream_t stream, const float* x, const float* m,
                          float* y, int b,int c,int h,int w) {
    return m?launch<false>(stream,x,m,y,b,c,h,w):launch<true>(stream,x,m,y,b,c,h,w);
}
