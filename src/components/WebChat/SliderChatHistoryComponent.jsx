import { useEffect, useRef, useState } from 'react';
import { FiSidebar } from "react-icons/fi";
import { motion } from 'framer-motion';
import Skeleton, { SkeletonTheme } from 'react-loading-skeleton'
import 'react-loading-skeleton/dist/skeleton.css'
import { RiSearch2Line } from "react-icons/ri";
import { MdDelete } from "react-icons/md";
import { FaEdit } from "react-icons/fa";
import { BiEdit } from "react-icons/bi";
import { PiArchiveDuotone } from "react-icons/pi";
import { RiChatHistoryFill } from "react-icons/ri";
import { BiSolidEdit } from "react-icons/bi";


function ChatHistoryContainer({
    title,
    id,
    DeleteHistoryMessageHandler,
    ChangeChatWindow,
    UpdateTitle,
    AddArchiveHandler,
    typeChat,
    RemoveArchiveHandler,
    ErrorToast,
    isSelected,
    onSelect
}) {

    const [showMenu, setShowMenu] = useState(false);
    const [isEditable, setIsEditable] = useState(false);
    const [editdetails, setEditDetails] = useState({ id: null, value: null });

    const RenameHandler = (id, value) => {
        setEditDetails({ id, value })
        setIsEditable(true);
        setShowMenu(false);
    }

    const UpdateTitleHandler = () => {
        if (isEditable && (editdetails.id && editdetails.value)) {
            UpdateTitle(editdetails.value, editdetails.id);
        }
        setIsEditable(false);
        setEditDetails({ id: null, value: null });
        setShowMenu(false);
    }

    const changeWindowHandler = (id)=>{
        if (!isEditable) {
            onSelect && onSelect(id);
            ChangeChatWindow && ChangeChatWindow(id);
        }
    }

    return (
        <div
            onMouseEnter={() => setShowMenu(true)}
            onMouseLeave={() => setShowMenu(false)}
            className={
                'flex items-center justify-between px-1 py-[5px] w-full rounded-md my-1 cursor-pointer h-9 ' +
                (isSelected ? ' bg-gray-100 border-l-2 border-quantchat' : ' bg-transparent hover:bg-gray-50')
            }
        >

            <div
                className={'flex items-center ml-2 w-full'}
                onClick={() => changeWindowHandler(id)}
                title={title}
            >
                {isEditable
                    ?
                    <input
                        autoFocus
                        onBlur={() => UpdateTitleHandler()}
                        onFocus={()=>setShowMenu(false)}
                        onKeyDown={(e) => { if (e.key === 'Enter') UpdateTitleHandler() }}
                        className='w-full outline-0 text-xs bg-transparent h-full border-b-2 border-quantchat pb-0.5'
                        value={editdetails.value}
                        onChange={(e) => setEditDetails({ ...editdetails, value: e.currentTarget.value })}
                    /> :
                    <span
                        className={'text-[10px] ml-0 font-semibold text-gray-700 hover:text-gray-900 line-clamp-1 w-[100px]'}
                        >
                        {title}
                    </span>
                }
            </div>

           { showMenu && <div
                className='menu-drop-chat-con rounded-md flex items-center flex-row space-x-0.5' >
                <div
                    onClick={() => RenameHandler(id, title)}
                    title='edit'
                    className='bg-gray-100 hover:bg-gray-100 cursor-pointer rounded-sm w-full flex items-center justify-start text-quantchat p-1'>
                    <FaEdit className='w-3 h-3 ' />
                </div>

                <div
                    onClick={() => typeChat === 'normal' ? AddArchiveHandler(id) : RemoveArchiveHandler(id)}
                    title={typeChat === 'normal' ? 'Archived' : 'UnArchived'}
                    className='bg-gray-100 hover:bg-gray-100 cursor-pointer rounded-sm w-full flex items-center justify-start text-quantchat p-1'>
                    <PiArchiveDuotone className='w-4 h-4 ' />
                </div>
                <div
                    title='delete'
                    onClick={() => DeleteHistoryMessageHandler(id)}
                    className=' cursor-pointer rounded-lg w-full flex items-center justify-start p-1 text-red-800'>
                    <MdDelete className='w-4 h-4 ' />
                </div>
            </div>}

        </div>
    )
}


/**
 * Time grouping utility:
 * Order and thresholds:
 * - Now (<= NOW_THRESHOLD_MS)
 * - Today  (same calendar day, > Now threshold)
 * - Yesterday (calendar day before)
 * - Last Week (2..7 days)
 * - Last Month (8..30 days)
 * - Month-Year buckets (older than 30 days, <=365)
 * - Year buckets (> 365 days)
 */

const NOW_THRESHOLD_MS = 60 * 1000; // 1 minute
const MS_PER_DAY = 1000 * 60 * 60 * 24;
const LAST_WEEK_DAYS = 7;
const LAST_MONTH_DAYS = 30;

function getChatDate(chat) {
    const candidates = ['createdAt', 'created_at', 'updatedAt', 'updated_at', 'timestamp', 'time', 'date'];
    for (const key of candidates) {
        if (chat && chat[key] !== undefined && chat[key] !== null) {
            const raw = chat[key];
            if (typeof raw === 'number' && String(raw).length === 10) {
                return new Date(raw * 1000);
            }
            const d = new Date(raw);
            if (!isNaN(d.getTime())) return d;
        }
    }
    // fallback to now
    return new Date();
}

function isSameCalendarDay(a, b) {
    return a.getFullYear() === b.getFullYear() &&
           a.getMonth() === b.getMonth() &&
           a.getDate() === b.getDate();
}

function isYesterday(date, now) {
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return date.getFullYear() === yesterday.getFullYear() &&
           date.getMonth() === yesterday.getMonth() &&
           date.getDate() === yesterday.getDate();
}

function formatMonthYear(date) {
    return date.toLocaleString(undefined, { month: 'short', year: 'numeric' }); // e.g., "Aug 2025"
}

function formatYear(date) {
    return date.getFullYear().toString();
}

function groupChatsByDate(chatList = [], now = new Date()) {
    const nowDate = (now instanceof Date) ? now : new Date(now);
    const groupsMap = new Map();

    const pushToGroup = (label, chat) => {
        if (!groupsMap.has(label)) groupsMap.set(label, []);
        groupsMap.get(label).push(chat);
    };

    for (const chat of chatList) {
        const date = getChatDate(chat);
        const diffMs = nowDate.getTime() - date.getTime();
        const diffDays = Math.floor(diffMs / MS_PER_DAY);

        if (diffMs <= NOW_THRESHOLD_MS) {
            pushToGroup('Now', chat);
        } else if (isSameCalendarDay(date, nowDate)) {
            pushToGroup('Today', chat);
        } else if (isYesterday(date, nowDate)) {
            pushToGroup('Yesterday', chat);
        } else if (diffDays <= LAST_WEEK_DAYS) {
            pushToGroup('Last Week', chat);
        } else if (diffDays <= LAST_MONTH_DAYS) {
            pushToGroup('Last Month', chat);
        } else if (diffDays <= 365) {
            pushToGroup(formatMonthYear(date), chat);
        } else {
            pushToGroup(formatYear(date), chat);
        }
    }

    // Build ordered groups array in required order
    const result = [];

    const pushIfExists = (label) => {
        if (groupsMap.has(label)) {
            const items = groupsMap.get(label).slice();
            items.sort((a, b) => getChatDate(b).getTime() - getChatDate(a).getTime());
            result.push({ title: label, items });
            groupsMap.delete(label);
        }
    };

    // Order for the top buckets
    pushIfExists('Now');
    pushIfExists('Today');
    pushIfExists('Yesterday');
    pushIfExists('Last Week');
    pushIfExists('Last Month');

    // remaining keys: month-year (contain letters) and year (only digits)
    const monthYearGroups = [];
    const yearGroups = [];

    for (const key of groupsMap.keys()) {
        if (/[a-zA-Z]/.test(key)) monthYearGroups.push(key);
        else yearGroups.push(key);
    }

    // Sort month-year descending by parsing to date (e.g., "Aug 2025")
    monthYearGroups.sort((a, b) => {
        const da = Date.parse(a);
        const db = Date.parse(b);
        return db - da;
    });

    for (const label of monthYearGroups) {
        const items = groupsMap.get(label).slice();
        items.sort((a, b) => getChatDate(b).getTime() - getChatDate(a).getTime());
        result.push({ title: label, items });
        groupsMap.delete(label);
    }

    // Sort year groups descending (numerical)
    yearGroups.sort((a, b) => Number(b) - Number(a));
    for (const label of yearGroups) {
        const items = groupsMap.get(label).slice();
        items.sort((a, b) => getChatDate(b).getTime() - getChatDate(a).getTime());
        result.push({ title: label, items });
        groupsMap.delete(label);
    }

    return result;
}


function SliderChatHistoryComponent(
    {
        chatHistoryData,
        DeleteHistoryMessageHandler,
        NewHistoryHandler,
        ChangeChatWindow,
        UpdateTitle,
        AddArchiveHandler,
        ArchData,
        RemoveArchiveHandler,
        ErrorToast,
        checkState
    }
) {

    const [isSideActive, setIsSideActive] = useState("inital");
    const [openChat, setOpenChat] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [searchChat, setSearchChat] = useState("");
    const [isArchied, setIsArchied] = useState(false);
    const [selectedChatId, setSelectedChatId] = useState(null);

    const [now, setNow] = useState(Date.now());
    const timersRef = useRef({ exactTimeout: null, fallbackInterval: null });

    const ChangeChatTypeHandler = () => setIsArchied(!isArchied);

    const OpenCloseSliderHandle = () => {
        if (isSideActive === 'open') {
            checkState !== undefined && checkState(false);
            setIsSideActive('close')
        } else {
            checkState !== undefined && checkState(true);
            setIsSideActive('open');
        }
    }

    const DeArchivedhandler = (id) => {
        RemoveArchiveHandler(id);
        ArchData.length === 1 && setIsArchied(false);
    }

    const StyleForSlider = (state) => {
        let style = ''
        switch (state) {
            case 'inital':
                style = ' w-10  bg-quantchat ';
                break;
            case 'open':
                style = ' w-56 ChatSideSliderClose px-2   bg-white ';
                break;

            case 'close':
                style = ` w-10 ChatSideSliderOpen  bg-quantchat  `;
                break;
            default:
                style = ' w-10  bg-quantchat ';
                break;
        }
        return style
    }

    const isOpen_Close = () => {
        return isSideActive === 'open'
    }

    // filtered lists
    const SearchData = chatHistoryData.filter((item) => {
        return item?.title?.toLowerCase()?.includes(searchChat.toLowerCase())
    })

    const AcrhivedSearchData = ArchData.filter((item) => {
        return item?.title?.toLowerCase()?.includes(searchChat.toLowerCase());
    })

    // grouped using current "now"
    const groupedSearchData = groupChatsByDate(SearchData, new Date(now));
    const groupedArchivedData = groupChatsByDate(AcrhivedSearchData, new Date(now));

    // loading effect unchanged but cleaned up timer
    useEffect(() => {
        setIsLoading(true)
        const t = setTimeout(() => {
            setIsLoading(false);
        }, 800)
        return () => clearTimeout(t);
    }, [searchChat, chatHistoryData, ArchData])

    useEffect(() => {
        // use a local reference to timersRef.current so the cleanup closure uses the same object
        const ref = timersRef.current;

        // cleanup previous timers on this ref object
        if (ref.exactTimeout) {
            clearTimeout(ref.exactTimeout);
            ref.exactTimeout = null;
        }
        if (ref.fallbackInterval) {
            clearInterval(ref.fallbackInterval);
            ref.fallbackInterval = null;
        }

        const nowMs = Date.now();
        let minMs = Infinity;

        // consider all chats for Now expiry calculation
        const allChats = [...(chatHistoryData || []), ...(ArchData || [])];

        for (const c of allChats) {
            const d = getChatDate(c);
            const diffMs = nowMs - d.getTime();
            if (diffMs <= NOW_THRESHOLD_MS) {
                // when will this chat leave the Now bucket?
                const msUntilExpiry = NOW_THRESHOLD_MS - diffMs + 50;
                if (msUntilExpiry < minMs) minMs = msUntilExpiry;
            }
        }

        // compute ms until next midnight to handle Today -> Yesterday boundary
        const nowDate = new Date(nowMs);
        const nextMidnight = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1).getTime();
        const msUntilMidnight = nextMidnight - nowMs + 50;
        if (msUntilMidnight > 0 && msUntilMidnight < minMs) minMs = msUntilMidnight;

        if (!isFinite(minMs)) {
            // start fallback interval
            ref.fallbackInterval = setInterval(() => setNow(Date.now()), 5000);
            // also set immediate now to ensure current view
            setNow(Date.now());
            return () => {
                if (ref.fallbackInterval) {
                    clearInterval(ref.fallbackInterval);
                    ref.fallbackInterval = null;
                }
            };
        }

        const clampedMs = Math.max(50, Math.min(minMs, 24 * 60 * 60 * 1000));

        // If clampedMs is small, update immediately
        if (clampedMs <= 100) {
            setNow(Date.now());
            // after updating, re-run effect to reschedule as data/state changed
            return;
        }

        ref.exactTimeout = setTimeout(() => {
            setNow(Date.now());
            // exact timeout executed; clear it and let effect re-run to schedule next
            ref.exactTimeout = null;
        }, clampedMs);

        // fallback interval as a safety
        ref.fallbackInterval = setInterval(() => setNow(Date.now()), 5000);

        return () => {
            if (ref.exactTimeout) {
                clearTimeout(ref.exactTimeout);
                ref.exactTimeout = null;
            }
            if (ref.fallbackInterval) {
                clearInterval(ref.fallbackInterval);
                ref.fallbackInterval = null;
            }
        };
    // Recompute schedule when chat lists change or the NOW threshold changes
    }, [chatHistoryData, ArchData]);

    // selection handler wrapping external ChangeChatWindow
    const handleSelect = (id) => {
        setSelectedChatId(id);
        ChangeChatWindow && ChangeChatWindow(id);
    }

    return (
        <div
            id='chat-side-view'
            className={
                StyleForSlider(isSideActive) + ' z-20 p-1 h-screen border-r top-[60px] fixed border-gray-100 '}

        >
            <style>{`
        /* Scoped to only affect the textarea with the chat-textarea class */
        .message-con{scroll-behavior: smooth;}
        .message-con::-webkit-scrollbar { width: 7px; }
        .message-con::-webkit-scrollbar-track { background: transparent; }
        .message-con::-webkit-scrollbar-thumb {
          background:rgba(30,30,30,0.1);
          border-radius: 6px;
          border: 2px solid rgba(0,0,0,0);
          background-clip: padding-box;
        }
          .message-con::-webkit-scrollbar-thumb:hover {
              background: rgba(93,63,211,0.35);  
              border-radius: 6px;
          border: 2px solid rgba(0,0,0,0);
          background-clip: padding-box;
          display:block;
          }
      `}</style>

            <div id="button-slider"
                className={(isOpen_Close() ? `justify-end ` : `justify-center `) + " flex items-center w-full"}
            >
                <div
                    onClick={() => OpenCloseSliderHandle()}
                    className='rounded-lg w-8 h-8 flex items-center justify-center hover:bg-[rgba(255,255,255,0.1)] cursor-pointer'>
                    <FiSidebar className={(isOpen_Close() ? 'text-quantchat' : ' text-white ') + ' w-5 h-5'} />
                </div>
            </div>
            <div
                id='chats-history-con'
                className={(!isOpen_Close() ? ' justify-center  ' : ' justify-start ') + ' flex items-center my-3 w-full'}
            >
                {!isOpen_Close() ?
                    <BiSolidEdit className='w-5 h-5 text-white' title='New Chat' onClick={() => NewHistoryHandler()} />
                    :

                    <motion.div
                        initial={{ opacity: 0.1, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className='search-con w-full my-2 text-black'>
                        <div
                            className='p-1 search-input-con bg-transparent flex items-center h-8 rounded-md w-full border border-gray-400 '
                        >
                            <RiSearch2Line />
                            <input
                                onChange={(e) => setSearchChat(e.target.value)}
                                placeholder='Search chats'
                                className='bg-transparent outline-0 w-[90%] text-[11px] pl-3 placeholder:text-gray-400 font-semibold'
                            />
                        </div>
                    </motion.div>

                }

            </div>


            <div
                id='chats-history-con'
                className={(!isOpen_Close() ? ' justify-center  ' : 'justify-start ') + ' flex items-center my-6 w-full'}
            >
                {isOpen_Close() &&
                    <div className='flex flex-col items-center w-full '>

                        <div
                            className={(isOpen_Close() ? `fade-in ` : `fade-out `) + ' flex items-center justify-between w-full pb-1 cursor-pointer'}
                            id="chat-id"
                            onClick={() => setOpenChat(!openChat)}
                        >
                            <div className='flex items-center '>
                                <img
                                    src='/logo.png'
                                    className='w-5 h-5 rounded-full'
                                    alt='quantrail-logo'
                                />
                                <h5 className='text-[13px] font-semibold text-black ml-2 flex items-center '>Chats</h5>

                            </div>

                            <div className='archied text-quantchat mr-2'>

                                <div
                                    onClick={() => ChangeChatTypeHandler()}
                                    className='w-6 h-6 flex items-center justify-center rounded-md hover:bg-gray-100'
                                    title={isArchied ? 'Chat history' : 'Archive chat'}
                                >
                                    {isArchied ? <RiChatHistoryFill /> : <PiArchiveDuotone className='w-4 h-4' />}
                                </div>

                            </div>
                        </div>

                        <div className='message-con w-full fade-in my-3 max-h-[70vh] overflow-y-scroll overflow-x-hidden '>
                            {isLoading ?

                                <SkeletonTheme baseColor="lightgray" highlightColor="gray" >
                                    <Skeleton count={3} className='h-4 opacity-70' />
                                </SkeletonTheme> :

                                (isArchied ?
                                    (
                                        groupedArchivedData.length > 0 ? (
                                            <div>
                                                {groupedArchivedData.map((group) => {
                                                    return (
                                                        <div key={group.title} className='my-2 w-full'>
                                                            <div className='text-xs text-gray-700 font-semibold text-start mb-1'>{group.title}</div>
                                                            <hr />
                                                            <div className='mt-2'>
                                                                {group.items.map((chat) => (
                                                                    <ChatHistoryContainer
                                                                        key={chat.id}
                                                                        id={chat.id}
                                                                        title={chat.title}
                                                                        DeleteHistoryMessageHandler={DeleteHistoryMessageHandler}
                                                                        ChangeChatWindow={ChangeChatWindow}
                                                                        UpdateTitle={UpdateTitle}
                                                                        typeChat='archived'
                                                                        RemoveArchiveHandler={DeArchivedhandler}
                                                                        ErrorToast={ErrorToast}
                                                                        isSelected={selectedChatId === chat.id}
                                                                        onSelect={handleSelect}
                                                                    />
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        ) : (
                                            <div className='text-[10px] text-gray-500 font-semibold text-center'>No Archived chat</div>
                                        )
                                    )
                                    :
                                    (
                                        groupedSearchData.length > 0 ?
                                            groupedSearchData.map((group) => {
                                                return (
                                                    <div key={group.title} className='my-2 w-full'>
                                                        <div className='text-xs text-gray-700 font-semibold text-start mb-1'>{group.title}</div>
                                                        <hr />
                                                        <div className='mt-2'>
                                                            {group.items.map((chat) => (
                                                                <ChatHistoryContainer
                                                                    key={chat.id}
                                                                    id={chat.id}
                                                                    title={chat.title}
                                                                    DeleteHistoryMessageHandler={DeleteHistoryMessageHandler}
                                                                    ChangeChatWindow={ChangeChatWindow}
                                                                    UpdateTitle={UpdateTitle}
                                                                    AddArchiveHandler={AddArchiveHandler}
                                                                    typeChat='normal'
                                                                    isSelected={selectedChatId === chat.id}
                                                                    onSelect={handleSelect}
                                                                />
                                                            ))}
                                                        </div>
                                                    </div>
                                                )
                                            })
                                            :
                                            <div className='text-[10px] text-center text-gray-500 font-semibold'>No Messages</div>
                                    )
                                )



                            }



                        </div>


                        {!isArchied && <div className='w-full my-1'>
                            <motion.button
                                onClick={() => NewHistoryHandler()}
                                disabled={(chatHistoryData.length === 0 && ArchData.length === 0)}
                                className={
                                    (chatHistoryData.length > 0 || ArchData.length > 0) ?
                                        'opacity-100 text-xs w-full bg-quantchat rounded-md text-white flex items-center justify-center h-9 font-medium ' :
                                        'opacity-45 cursor-not-allowed text-xs w-full bg-gray-700 rounded-md text-gray-300 flex items-center justify-center h-9 font-medium '}>
                                <BiEdit className='mr-1' /> Add New Chat
                            </motion.button>
                        </div>}
                    </div>}


            </div>




        </div>
    )
}

export default SliderChatHistoryComponent