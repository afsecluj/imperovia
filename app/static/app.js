(() => {
  const { createElement: h, useEffect, useMemo, useState, Fragment } = React;
  const API = "/api";
  const todayPlus = (days = 0) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); };
  const money = (value) => `${value} RON`;
  const texts = {
    ro:{title:"EuroStay React",subtitle:"Doar hoteluri reale, fără duplicate. Interfața este în React, iar datele se salvează în SQLite.",search:"Caută",searchPlaceholder:"hotel, oraș, țară",login:"Autentificare",register:"Înregistrare",logout:"Ieșire",name:"Nume",email:"Email",password:"Parolă",adminSetup:"Configurare admin",createAdmin:"Creează admin",adminName:"Nume admin",adminEmail:"Email admin",adminPassword:"Parolă admin",book:"Rezervă",reviews:"Review-uri",addReview:"Adaugă review",deleteReview:"Șterge review",bookings:"Rezervările mele",cancelBooking:"Anulează rezervarea",noBookings:"Nu există rezervări.",hotel:"Hotel",save:"Salvează",priceFrom:"Preț de la",database:"SQLite reală",realOnly:"Doar hoteluri reale",aiTitle:"Asistent AI local",aiPlaceholder:"Scrie: Cluj, Paris, spa, 5 stele, sub 1000",send:"Trimite",clientInfo:"Poți fi admin sau client, poți rezerva, anula și gestiona review-uri."},
    en:{title:"EuroStay React",subtitle:"Real hotels only, no duplicates. The interface is in React and data is stored in SQLite.",search:"Search",searchPlaceholder:"hotel, city, country",login:"Login",register:"Register",logout:"Logout",name:"Name",email:"Email",password:"Password",adminSetup:"Admin setup",createAdmin:"Create admin",adminName:"Admin name",adminEmail:"Admin email",adminPassword:"Admin password",book:"Book",reviews:"Reviews",addReview:"Add review",deleteReview:"Delete review",bookings:"My bookings",cancelBooking:"Cancel booking",noBookings:"No bookings yet.",hotel:"Hotel",save:"Save",priceFrom:"Price from",database:"Real SQLite",realOnly:"Real hotels only",aiTitle:"Local AI assistant",aiPlaceholder:"Type: Cluj, Paris, spa, 5 stars, under 1000",send:"Send",clientInfo:"You can be admin or client, make bookings, cancel them and manage reviews."}
  };
  const t = (lang, key) => (texts[lang] && texts[lang][key]) || texts.en[key] || key;

  async function api(path, method="GET", body=null){
    const response = await fetch(`${API}${path}`, {method, headers: body ? {"Content-Type":"application/json"} : {}, body: body ? JSON.stringify(body) : null});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || "Error");
    return data;
  }

  function useHotelImage(title){
    const [src, setSrc] = useState("");
    useEffect(() => {
      let active = true;
      fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`)
        .then((res) => (res.ok ? res.json() : Promise.reject()))
        .then((data) => { if (active) setSrc(data && (data.originalimage?.source || data.thumbnail?.source || "")); })
        .catch(() => { if (active) setSrc(""); });
      return () => { active = false; };
    }, [title]);
    return src || "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ac/No_image_available.svg/640px-No_image_available.svg.png";
  }

  function HotelImage(props){
    const src = useHotelImage(props.title);
    return h("img", {
      src,
      alt: props.alt,
      onError: (e) => { e.currentTarget.src = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ac/No_image_available.svg/640px-No_image_available.svg.png"; }
    });
  }

  function ReviewForm(props){
    const [rating, setRating] = useState("5");
    const [comment, setComment] = useState("");
    return h("form", {
      onSubmit:(e)=>{e.preventDefault(); if(!comment.trim()) return; props.onSubmit(Number(rating), comment.trim()); setComment(""); setRating("5");},
      style:{display:"grid", gap:8}
    }, [
      h("select",{className:"select",value:rating,onChange:(e)=>setRating(e.target.value),disabled:props.disabled}, [5,4,3,2,1].map((v)=>h("option",{key:v,value:v},v))),
      h("input",{className:"input",value:comment,onChange:(e)=>setComment(e.target.value),placeholder:t(props.lang,"addReview"),disabled:props.disabled}),
      h("button",{className:"button secondary",type:"submit",disabled:props.disabled},t(props.lang,"save"))
    ]);
  }

  function ChatBox(props){
    const [input, setInput] = useState("");
    const [messages, setMessages] = useState([]);
    useEffect(()=>{
      setMessages([{role:"assistant", text: props.lang==="ro" ? "Salut. Pot filtra hoteluri reale după oraș, preț, stele și dotări." : "Hello. I can filter real hotels by city, price, stars and amenities."}]);
    }, [props.lang]);

    function ask(text){
      const query = text.toLowerCase();
      const priceMatch = query.match(/(?:sub|under)\s+(\d{2,5})/);
      const starMatch = query.match(/([1-5])\s*(?:stele|stars?)/);
      const maxPrice = priceMatch ? Number(priceMatch[1]) : null;
      const stars = starMatch ? Number(starMatch[1]) : null;
      const matches = props.hotels.filter((hotel)=>{
        const blob = [hotel.name, hotel.city, hotel.country, hotel.description].concat(hotel.amenities || []).join(" ").toLowerCase();
        const tokens = query.split(/\s+/).filter((token)=>token.length > 2);
        const textOk = tokens.length ? tokens.some((token)=>blob.includes(token)) : true;
        const priceOk = maxPrice ? hotel.priceRON <= maxPrice : true;
        const starsOk = stars ? Number(hotel.stars) === stars : true;
        return textOk && priceOk && starsOk;
      }).slice(0, 5);
      const answer = matches.length
        ? matches.map((hotel)=>`${hotel.name} — ${hotel.city} — ${hotel.stars}★ — ${money(hotel.priceRON)}`).join("\n")
        : (props.lang==="ro" ? "Nu am găsit hoteluri reale potrivite." : "I could not find matching real hotels.");
      setMessages((state)=>state.concat([{role:"user", text}, {role:"assistant", text:answer}]));
      props.onSelectSearch(text);
      setInput("");
    }

    return h("section",{className:"panel side"},[
      h("h2",{className:"sectionTitle"},t(props.lang,"aiTitle")),
      h("div",{className:"chatList"},messages.map((m,i)=>h("div",{key:i,className:`chatItem ${m.role}`},[
        h("strong",null,m.role==="assistant"?"AI":"You"),
        h("div",{style:{whiteSpace:"pre-wrap"}},m.text)
      ]))),
      h("form",{onSubmit:(e)=>{e.preventDefault(); if(input.trim()) ask(input.trim());},style:{display:"grid",gap:8}},[
        h("input",{className:"input",value:input,onChange:(e)=>setInput(e.target.value),placeholder:t(props.lang,"aiPlaceholder")}),
        h("button",{className:"button",type:"submit"},t(props.lang,"send"))
      ])
    ]);
  }

  function App(){
    const [lang, setLang] = useState(localStorage.getItem("lang") || "ro");
    const [hotels, setHotels] = useState([]);
    const [users, setUsers] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [reviews, setReviews] = useState({});
    const [session, setSession] = useState(JSON.parse(localStorage.getItem("session") || "null"));
    const [search, setSearch] = useState("");
    const [checkIn, setCheckIn] = useState(todayPlus(7));
    const [checkOut, setCheckOut] = useState(todayPlus(9));
    const [guests, setGuests] = useState(2);
    const [authMode, setAuthMode] = useState("login");
    const [authForm, setAuthForm] = useState({name:"", email:"", password:""});
    const [adminForm, setAdminForm] = useState({name:"Admin", email:"admin@eurostay.app", password:"admin123"});

    useEffect(()=>{localStorage.setItem("lang", lang);}, [lang]);
    useEffect(()=>{localStorage.setItem("session", JSON.stringify(session));}, [session]);

    async function loadAll(){
      const [hotelsData, sessionData] = await Promise.all([api("/hotels"), api("/session-data")]);
      setHotels(hotelsData);
      setUsers(sessionData.users || []);
      setBookings(sessionData.bookings || []);
      setReviews(sessionData.reviews || {});
    }

    useEffect(()=>{ loadAll(); }, []);

    const hasAdmin = users.some((u)=>u.role === "admin");
    const myBookings = bookings.filter((b)=>b.user_id === (session && session.id));

    const filteredHotels = useMemo(()=>{
      const query = search.trim().toLowerCase();
      if(!query) return hotels;
      return hotels.filter((hotel)=>[hotel.name, hotel.city, hotel.country, hotel.locationName, hotel.description].concat(hotel.amenities || []).join(" ").toLowerCase().includes(query));
    }, [hotels, search]);

    async function handleAuth(e){
      e.preventDefault();
      try {
        const route = authMode === "register" ? "/register" : "/login";
        const result = await api(route, "POST", authForm);
        setSession(result.user);
        await loadAll();
      } catch(error) {
        alert(error.message);
      }
    }

    async function handleCreateAdmin(e){
      e.preventDefault();
      try {
        const result = await api("/register", "POST", Object.assign({}, adminForm, {role:"admin"}));
        setSession(result.user);
        await loadAll();
      } catch(error) {
        alert(error.message);
      }
    }

    async function reserveHotel(hotel){
      if(!session) return;
      const nights = Math.max(1, Math.round((new Date(checkOut)-new Date(checkIn))/86400000));
      await api("/bookings","POST",{
        user_id:session.id,
        hotel_id:hotel.id,
        hotel_name:hotel.name,
        city:hotel.city,
        check_in:checkIn,
        check_out:checkOut,
        guests,
        nights,
        total_ron:hotel.priceRON*nights
      });
      await loadAll();
    }

    async function cancelBooking(id){
      if(!session) return;
      await api(`/bookings/${id}?user_id=${session.id}`,"DELETE");
      await loadAll();
    }

    async function addReview(hotelId,rating,comment){
      if(!session) return;
      await api("/reviews","POST",{
        hotel_id:hotelId,
        user_id:session.id,
        user_name:session.name,
        rating,
        comment
      });
      await loadAll();
    }

    async function removeReview(reviewId){
      if(!session) return;
      await api(`/reviews/${reviewId}?user_id=${session.id}`,"DELETE");
      await loadAll();
    }

    return h("div",{className:"app"},[
      h("section",{className:"header"},[
        h("div",{className:"hero"},[
          h("h1",null,t(lang,"title")),
          h("p",null,t(lang,"subtitle")),
          h("div",{className:"badges"},[
            h("span",{className:"badge"},`${hotels.length} ${t(lang,"realOnly")}`),
            h("span",{className:"badge"},t(lang,"database"))
          ])
        ]),
        h("div",{className:"authBox"},[
          h("select",{className:"select",value:lang,onChange:(e)=>setLang(e.target.value)},[
            h("option",{value:"ro"},"RO"),
            h("option",{value:"en"},"EN")
          ]),
          !session ? h(Fragment,null,[
            !hasAdmin ? h("form",{onSubmit:handleCreateAdmin,style:{display:"grid",gap:8}},[
              h("strong",null,t(lang,"adminSetup")),
              h("input",{className:"input",placeholder:t(lang,"adminName"),value:adminForm.name,onChange:(e)=>setAdminForm((s)=>Object.assign({},s,{name:e.target.value}))}),
              h("input",{className:"input",placeholder:t(lang,"adminEmail"),value:adminForm.email,onChange:(e)=>setAdminForm((s)=>Object.assign({},s,{email:e.target.value}))}),
              h("input",{className:"input",type:"password",placeholder:t(lang,"adminPassword"),value:adminForm.password,onChange:(e)=>setAdminForm((s)=>Object.assign({},s,{password:e.target.value}))}),
              h("button",{className:"button",type:"submit"},t(lang,"createAdmin"))
            ]) : null,
            h("form",{onSubmit:handleAuth,style:{display:"grid",gap:8}},[
              authMode==="register" ? h("input",{className:"input",placeholder:t(lang,"name"),value:authForm.name,onChange:(e)=>setAuthForm((s)=>Object.assign({},s,{name:e.target.value}))}) : null,
              h("input",{className:"input",placeholder:t(lang,"email"),value:authForm.email,onChange:(e)=>setAuthForm((s)=>Object.assign({},s,{email:e.target.value}))}),
              h("input",{className:"input",type:"password",placeholder:t(lang,"password"),value:authForm.password,onChange:(e)=>setAuthForm((s)=>Object.assign({},s,{password:e.target.value}))}),
              h("button",{className:"button",type:"submit"},t(lang,authMode)),
              h("button",{className:"button secondary",type:"button",onClick:()=>setAuthMode((state)=>state==="login"?"register":"login")},authMode==="login"?t(lang,"register"):t(lang,"login"))
            ])
          ]) : h(Fragment,null,[
            h("strong",null,`${session.name} · ${session.role}`),
            h("div",{className:"small"},t(lang,"clientInfo")),
            h("button",{className:"button secondary",onClick:()=>setSession(null)},t(lang,"logout"))
          ])
        ])
      ]),
      h("section",{className:"layout"},[
        h("aside",{className:"panel"},[
          h("h2",{className:"sectionTitle"},t(lang,"search")),
          h("input",{className:"input",value:search,onChange:(e)=>setSearch(e.target.value),placeholder:t(lang,"searchPlaceholder")}),
          h("input",{className:"input",type:"date",value:checkIn,onChange:(e)=>setCheckIn(e.target.value)}),
          h("input",{className:"input",type:"date",value:checkOut,onChange:(e)=>setCheckOut(e.target.value)}),
          h("input",{className:"input",type:"number",min:"1",max:"10",value:guests,onChange:(e)=>setGuests(Number(e.target.value))})
        ]),
        h("main",null,[
          h("section",{className:"stats"},[
            h("div",{className:"stat"},[h("div",{className:"statLabel"},t(lang,"realOnly")),h("div",{className:"statValue"},String(hotels.length))]),
            h("div",{className:"stat"},[h("div",{className:"statLabel"},t(lang,"search")),h("div",{className:"statValue"},String(filteredHotels.length))]),
            h("div",{className:"stat"},[h("div",{className:"statLabel"},t(lang,"bookings")),h("div",{className:"statValue"},String(myBookings.length))]),
            h("div",{className:"stat"},[h("div",{className:"statLabel"},t(lang,"database")),h("div",{className:"statValue"},"SQLite")])
          ]),
          h("section",{className:"grid"},filteredHotels.map((hotel)=>{
            const reviewList = reviews[hotel.id] || [];
            const average = reviewList.length ? (reviewList.reduce((sum,item)=>sum+item.rating,0)/reviewList.length).toFixed(1) : "0";
            return h("article",{className:"card",key:hotel.id},[
              h(HotelImage,{title:hotel.wikiTitle,alt:hotel.name}),
              h("div",{className:"cardBody"},[
                h("div",{className:"cardHead"},[
                  h("div",null,[h("h3",{className:"title"},hotel.name),h("div",{className:"sub"},`${hotel.city}, ${hotel.country} · ${hotel.stars}★`)]),
                  h("strong",null,`${t(lang,"priceFrom")} ${money(hotel.priceRON)}`)
                ]),
                h("div",{className:"desc"},hotel.description),
                h("div",{className:"small"},[h("strong",null,`${t(lang,"hotel")}: `),hotel.locationName]),
                h("div",{className:"features"},hotel.amenities.map((item)=>h("span",{className:"feature",key:item},item))),
                h("div",{className:"small"},`${t(lang,"reviews")}: ${average} / 5 (${reviewList.length})`),
                reviewList.length ? h("div",{className:"reviewList"},reviewList.slice(0,2).map((review)=>h("div",{className:"reviewItem",key:review.id},[
                  h("strong",null,review.user_name),
                  h("span",null,`${review.rating} / 5`),
                  h("span",null,review.comment),
                  session && session.id===review.user_id ? h("button",{className:"button secondary",onClick:()=>removeReview(review.id)},t(lang,"deleteReview")) : null
                ]))) : null,
                h("button",{className:"button",disabled:!session,onClick:()=>reserveHotel(hotel)},t(lang,"book")),
                h(ReviewForm,{disabled:!session,onSubmit:(rating,comment)=>addReview(hotel.id,rating,comment),lang})
              ])
            ]);
          }))
        ]),
        h("div",{style:{display:"grid",gap:18}},[
          h("aside",{className:"panel side"},[
            h("h2",{className:"sectionTitle"},t(lang,"bookings")),
            h("div",{className:"bookingList"},myBookings.length ? myBookings.map((booking)=>h("div",{className:"booking",key:booking.id},[
              h("strong",null,booking.hotel_name),
              h("span",null,booking.city),
              h("span",null,`${booking.check_in} → ${booking.check_out}`),
              h("span",null,`${booking.nights} nights · ${booking.guests} guests`),
              h("span",null,money(booking.total_ron)),
              h("button",{className:"button secondary",onClick:()=>cancelBooking(booking.id)},t(lang,"cancelBooking"))
            ])) : h("div",{className:"small"},t(lang,"noBookings")))
          ]),
          h(ChatBox,{hotels,onSelectSearch:setSearch,lang})
        ])
      ])
    ]);
  }

  ReactDOM.createRoot(document.getElementById("root")).render(h(App));
})();
