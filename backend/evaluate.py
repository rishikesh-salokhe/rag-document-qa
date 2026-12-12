from ragas import evaluate
from ragas.metrics import faithfulness, answer_relevancy, context_precision
from ragas.llms import LangchainLLMWrapper
from datasets import Dataset
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from langchain_community.vectorstores import Chroma
from langchain.chains import RetrievalQA
from dotenv import load_dotenv

load_dotenv()

CHROMA_DIR = "chroma_db"

def run_evaluation(question: str):
    embeddings = OpenAIEmbeddings()
    vectorstore = Chroma(
        persist_directory=CHROMA_DIR,
        embedding_function=embeddings
    )
    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
    chain = RetrievalQA.from_chain_type(
        llm=llm,
        retriever=vectorstore.as_retriever(search_kwargs={"k": 4}),
        return_source_documents=True
    )

    result = chain.invoke({"query": question})
    answer = result["result"]
    contexts = [doc.page_content for doc in result["source_documents"]]

    data = {
        "question": [question],
        "answer": [answer],
        "contexts": [contexts],
        "ground_truth": [question]
    }
    dataset = Dataset.from_dict(data)

    ragas_llm = LangchainLLMWrapper(ChatOpenAI(model="gpt-4o-mini", temperature=0))
    for metric in [faithfulness, answer_relevancy, context_precision]:
        metric.llm = ragas_llm

    scores = evaluate(dataset, metrics=[faithfulness, answer_relevancy, context_precision])

    print(f"\nQuestion: {question}")
    print(f"Answer: {answer}")
    print(f"Faithfulness:       {round(scores['faithfulness'], 4)}")
    print(f"Answer Relevancy:   {round(scores['answer_relevancy'], 4)}")
    print(f"Context Precision:  {round(scores['context_precision'], 4)}")

if __name__ == "__main__":
    q = input("Enter your question: ")
    run_evaluation(q)