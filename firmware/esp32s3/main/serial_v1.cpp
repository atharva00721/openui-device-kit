#include "serial_v1.hpp"
#include <array>
#include <cstdio>
#include <limits>

namespace spectre::bench {
namespace {
using View=std::string_view;
template<class... T> Reply reply(const char* fmt,T... values){
  Reply out;
  const auto n=std::snprintf(out.text.data(),out.text.size(),fmt,values...);
  if(n>0&&static_cast<std::size_t>(n)<out.text.size())out.size=static_cast<std::size_t>(n);
  return out;
}
Reply err(View op,const char* code){
  return reply("ERR|%.*s|%s\n",static_cast<int>(op.size()),op.data(),code);
}
bool dec(View text,std::uint64_t& result,bool allow_zero=true){
  if(text.empty()||text.size()>20)return false;
  result=0;
  for(char c:text){
    if(c<'0'||c>'9')return false;
    const auto d=static_cast<unsigned>(c-'0');
    if(result>(std::numeric_limits<std::uint64_t>::max()-d)/10)return false;
    result=result*10+d;
  }
  return allow_zero||result!=0;
}
int nibble(char c){
  if(c>='0'&&c<='9')return c-'0';
  if(c>='a'&&c<='f')return c-'a'+10;
  return -1;
}
bool crc_hex(View text,std::uint32_t& out){
  if(text.size()!=8)return false;
  out=0;
  for(char c:text){const auto n=nibble(c);if(n<0)return false;out=(out<<4)|static_cast<unsigned>(n);}
  return true;
}
std::uint32_t crc(std::uint32_t c,unsigned byte){
  c^=byte;
  for(int i=0;i<8;i++)c=(c>>1)^(0xedb88320u&(0u-(c&1u)));
  return c;
}
const char* phase_name(Phase phase){
  switch(phase){
    case Phase::Idle:return "idle";
    case Phase::Receiving:return "receiving";
    case Phase::Ready:return "ready";
    case Phase::Interrupted:return "interrupted";
  }
  return "idle";
}
const char* error_name(Error e){
  switch(e){
    case Error::StaleGeneration:return "stale";
    case Error::StreamClosed:return "closed";
    case Error::InvalidIdentity:return "bad-id";
    case Error::WrongRetry:return "wrong-retry";
    case Error::Limit:return "limit";
    case Error::UnsupportedVersion:return "unsupported-version";
    case Error::InvalidFrame:return "invalid-snapshot";
    default:return "core";
  }
}
}
void SerialV1::release_touch(){
  if(touch_down_&&host_.cancel_touch)host_.cancel_touch(host_.context);
  touch_down_=false;
}
void SerialV1::cancel(){
  receiving_=false;want_=have_=0;
  if(generation_)panel_.interrupt(core_token_);
  release_touch();
}
void SerialV1::disconnected(){ cancel(); }
void SerialV1::overflow(){ if(panel_.state().phase==Phase::Receiving)cancel(); }
void SerialV1::tick(std::uint64_t now){
  if(panel_.state().phase==Phase::Receiving && now>=progress_ && now-progress_>=timeout_ms)cancel();
}

Reply SerialV1::line(View text,std::uint64_t now){
  tick(now);
  if(!text.empty()&&text.back()=='\r')text.remove_suffix(1);
  if(text.empty()||text.size()>max_line){overflow();return err("?","line-limit");}
  for(unsigned char c:text)if(c<32||c>126){overflow();return err("?","invalid-ascii");}
  std::array<View,5> args{};
  std::size_t size=0;
  for(;;){
    if(size==args.size()){overflow();return err("?","arity");}
    const auto p=text.find('|');args[size++]=text.substr(0,p);
    if(p==View::npos)break;
    text.remove_prefix(p+1);
  }
  const auto cmd=args[0];
  if(cmd=="HELLO"&&size==1)return reply("HELLO|SPECTRE|1|480|360|esp32s3-headless\n");
  if(cmd=="STATE"&&size==1){
    const auto s=panel_.state();const auto c=host_.counters?host_.counters(host_.context):Counters{};
    return reply("STATE|%llu|%s|%d|%d|%lu|%d|%lu|%lu|%lu\n",
      static_cast<unsigned long long>(generation_),phase_name(s.phase),s.level,s.applied,
      static_cast<unsigned long>(s.commits),static_cast<int>(s.touched),static_cast<unsigned long>(c.paints),
      static_cast<unsigned long>(c.heap_free),static_cast<unsigned long>(c.heap_min));
  }
  if(cmd=="METRICS"&&size==1){
    if(!host_.metrics)return err(cmd,"unsupported");
    const auto m=host_.metrics(host_.context);
    return reply("METRICS|%lu|%lu|%lu\n",static_cast<unsigned long>(m.dma_free),
      static_cast<unsigned long>(m.dma_largest),static_cast<unsigned long>(m.main_stack_low));
  }
  if(cmd=="START"){
    if(size!=3||(args[2]!="fresh"&&args[2]!="retry"))return err(cmd,"arity");
    Generation token=0;
    // Do not let a held pointer complete an old gesture on a new frame.
    release_touch();
    const auto r=panel_.begin(args[1],args[2]=="fresh"?Start::Fresh:Start::Retry,token);
    if(!r)return err(cmd,error_name(r.code));
    core_token_=token;generation_=epoch_+token;receiving_=false;want_=have_=0;progress_=now;
    return reply("OK|START|%llu\n",static_cast<unsigned long long>(generation_));
  }
  const bool known=cmd=="FRAME"||cmd=="DATA"||cmd=="END"||cmd=="FAIL"||cmd=="TOUCH"||cmd=="PING";
  if(!known)return err("?","unknown-command");
  std::uint64_t token=0;
  if(!dec(args[1],token,false)||token!=generation_)return err(cmd,"stale");
  if(cmd=="FAIL"){
    if(size!=2)return err(cmd,"arity");
    auto r=panel_.interrupt(core_token_);
    if(!r)return err(cmd,error_name(r.code));
    cancel();return reply("OK|FAIL|%llu\n",static_cast<unsigned long long>(generation_));
  }
  if(cmd=="TOUCH"){
    if(!host_.touch||!host_.cancel_touch)return err(cmd,"disabled");
    std::uint64_t x=0,y=0;
    if(size!=5||!dec(args[2],x)||!dec(args[3],y)||x>=width||y>=height||
      (args[4]!="0"&&args[4]!="1"))return err(cmd,"bad-point");
    touch_down_=args[4]=="1";host_.touch(host_.context,static_cast<int>(x),static_cast<int>(y),touch_down_);
    return reply("OK|TOUCH|%llu\n",static_cast<unsigned long long>(generation_));
  }
  if(panel_.state().phase!=Phase::Receiving)return err(cmd,"closed");
  auto abort=[&](const char* reason){cancel();return err(cmd,reason);};
  if(cmd=="PING"){
    if(size!=2)return abort("arity");
    progress_=now;return reply("OK|PING|%llu\n",static_cast<unsigned long long>(generation_));
  }
  if(cmd=="FRAME"){
    std::uint64_t length=0;
    if(receiving_)return abort("unfinished-frame");
    if(size!=4||!dec(args[2],length,false)||length>frame_.size()||!crc_hex(args[3],crc_want_))
      return abort("bad-frame");
    want_=static_cast<std::size_t>(length);have_=0;crc_acc_=0xffffffff;
    receiving_=true;progress_=now;
    return reply("OK|FRAME|%llu\n",static_cast<unsigned long long>(generation_));
  }
  if(!receiving_)return abort("no-frame");
  if(cmd=="DATA"){
    std::uint64_t offset=0;const auto hex=args[3];
    if(size!=4||!dec(args[2],offset)||offset!=have_||hex.empty()||
       hex.size()%2||hex.size()/2>max_chunk||hex.size()/2>want_-have_)return abort("bad-chunk");
    for(std::size_t i=0;i<hex.size();i+=2){
      const int first=nibble(hex[i]),last=nibble(hex[i+1]);
      if(first<0||last<0)return abort("bad-hex");
      const unsigned v=(static_cast<unsigned>(first)<<4)|static_cast<unsigned>(last);
      frame_[have_++]=static_cast<char>(v);crc_acc_=crc(crc_acc_,v);
    }
    progress_=now;
    return reply("OK|DATA|%u\n",static_cast<unsigned>(have_));
  }
  if(size!=2||have_!=want_||(crc_acc_^0xffffffffu)!=crc_want_)return abort("checksum-or-size");
  const auto r=panel_.submit(core_token_,{View{frame_.data(),have_}});
  if(!r)return abort(error_name(r.code));
  receiving_=false;want_=have_=0;progress_=now;
  return reply("OK|END|%llu\n",static_cast<unsigned long long>(generation_));
}
} // namespace spectre::bench
