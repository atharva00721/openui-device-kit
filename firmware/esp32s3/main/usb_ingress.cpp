#include "usb_ingress.hpp"

namespace spectre::bench {

bool UsbIngress::send(std::string_view text){
  if(text.empty())return true;
  // A prior short write could leave the receiving host mid-line. Re-establish
  // the outbound line boundary before any new reply. This LF is output only.
  if((tx_split_&&!sink_(context_,"\n"))||!sink_(context_,text)){
    tx_split_=tx_fault_=true;
    return false;
  }
  tx_split_=false;
  return true;
}

void UsbIngress::event(std::string_view text){
  if(!tx_fault_)send(text);
}

bool UsbIngress::settle_tx_fault(){
  if(!tx_fault_)return false;
  tx_fault_=false;
  if(used_){used_=0;drop_=Drop::Transport;}
  // No reentry into Panel while its action callback or pointer handler runs.
  device_.disconnected();
  return true;
}

void UsbIngress::quarantine(Drop reason){
  used_=0;drop_=reason;
  // A malformed/interrupted line must also cancel a held synthetic gesture.
  device_.disconnected();
}

void UsbIngress::tick(std::uint64_t now){
  settle_tx_fault();
  device_.tick(now);
  if(used_&&now>=last_byte_&&now-last_byte_>=line_timeout_ms)quarantine(Drop::TimedOut);
}

void UsbIngress::feed(std::string_view bytes,std::uint64_t now){
  tick(now);
  const auto drop_unconsumed=[&](){if(bytes.back()!='\n')drop_=Drop::Transport;};
  for(char byte:bytes){
    if(byte=='\n'){
      if(drop_!=Drop::None){
        const auto reason=drop_;
        used_=0;drop_=Drop::None;
        if(!send(reason==Drop::TimedOut?"ERR|?|line-timeout\n":reason==Drop::TooLong?"ERR|?|line-limit\n":"ERR|?|line-resync\n")){
          settle_tx_fault();drop_unconsumed();break;
        }
      }else if(used_){
        const auto reply=device_.line({line_.data(),used_},now);
        used_=0;
        if(settle_tx_fault()){drop_unconsumed();break;}  // action event failed during dispatch
        if(!send(reply.view())){settle_tx_fault();drop_unconsumed();break;}
      } // Empty LF is inert when idle.
      continue;
    }
    if(drop_!=Drop::None)continue;
    if(used_>=line_.size()){
      quarantine(Drop::TooLong);
      continue;
    }
    line_[used_++]=byte;last_byte_=now;
  }
}

void UsbIngress::disconnected(){
  tx_fault_=false;
  // The endpoint might have handed a partial response to the previous host.
  // This delimiter, when needed, is only ever sent to the host, not parsed in.
  tx_split_=true;
  used_=0;drop_=Drop::None;
  device_.disconnected();
}
} // namespace spectre::bench
